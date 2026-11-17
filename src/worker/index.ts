import { Hono } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";

type Env = {
  Bindings: {
    DB: D1Database;
    ACCESS_TEAM_DOMAIN?: string; // e.g. myteam.cloudflareaccess.com
    ACCESS_AUD?: string; // Application Audience (AUD) tag
    DISABLE_AUTH?: string; // "true" only in .dev.vars for local development
  };
};

const app = new Hono<Env>();

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

// Verifies the Cloudflare Access JWT on every /api request. Fails closed if not configured.
app.use("/api/*", async (c, next) => {
  if (c.env.DISABLE_AUTH === "true") return next();

  const team = c.env.ACCESS_TEAM_DOMAIN;
  const aud = c.env.ACCESS_AUD;
  if (!team || !aud) return c.json({ error: "Auth not configured" }, 500);

  const token = c.req.header("Cf-Access-Jwt-Assertion");
  if (!token) return c.json({ error: "Unauthorized" }, 401);

  let jwks = jwksCache.get(team);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`));
    jwksCache.set(team, jwks);
  }
  try {
    await jwtVerify(token, jwks, { issuer: `https://${team}`, audience: aud });
  } catch {
    return c.json({ error: "Unauthorized" }, 401);
  }
  return next();
});

const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

app.get("/api/health", (c) => c.json({ ok: true }));

// Categories
app.get("/api/categories", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, name FROM categories ORDER BY name"
  ).all();
  return c.json(results);
});

app.post("/api/categories", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  try {
    const row = await c.env.DB.prepare(
      "INSERT INTO categories (name) VALUES (?) RETURNING id, name"
    )
      .bind(name)
      .first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Category already exists" }, 409);
  }
});

app.delete("/api/categories/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM categories WHERE id = ?")
    .bind(Number(c.req.param("id")))
    .run();
  return c.body(null, 204);
});

// Transactions
app.get("/api/transactions", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT t.id, t.date, t.amount_cents, t.description, t.category_id, c.name AS category
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
     ORDER BY t.date DESC, t.id DESC LIMIT 500`
  ).all();
  return c.json(results);
});

app.post("/api/transactions", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (
    !b ||
    !isDate(b.date) ||
    !Number.isInteger(b.amount_cents) ||
    (b.description != null && typeof b.description !== "string") ||
    (b.category_id != null && !Number.isInteger(b.category_id))
  ) {
    return c.json({ error: "Invalid transaction" }, 400);
  }
  const row = await c.env.DB.prepare(
    `INSERT INTO transactions (date, amount_cents, description, category_id)
     VALUES (?, ?, ?, ?) RETURNING id, date, amount_cents, description, category_id`
  )
    .bind(b.date, b.amount_cents, (b.description ?? "").slice(0, 500), b.category_id ?? null)
    .first();
  return c.json(row, 201);
});

app.delete("/api/transactions/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM transactions WHERE id = ?")
    .bind(Number(c.req.param("id")))
    .run();
  return c.body(null, 204);
});

export default app;
