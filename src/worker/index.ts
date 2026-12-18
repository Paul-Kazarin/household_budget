import { Hono } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { INSTALLED_VERSION, UpdateError, runUpdate, updatesEnabled, type UpdateEnv } from "./update";

type Env = {
  Bindings: {
    DB: D1Database;
    ACCESS_TEAM_DOMAIN?: string; // e.g. myteam.cloudflareaccess.com
    ACCESS_AUD?: string; // Application Audience (AUD) tag
    DISABLE_AUTH?: string; // "true" only in .dev.vars for local development
    RESEND_API_KEY?: string; // secret: wrangler secret put RESEND_API_KEY
    SUSPICIOUS_EMAIL_TO?: string; // where suspicious-transaction emails go
    EMAIL_FROM?: string; // defaults to Resend's sandbox sender
    DEV_USER_EMAIL?: string; // local development only (with DISABLE_AUTH): the signed-in user
    MAX_USERS?: string; // how many people may have an account in this database (default 200); new ones are refused after that
  } & Omit<UpdateEnv, "DB" | "ACCESS_TEAM_DOMAIN" | "ACCESS_AUD" | "SUSPICIOUS_EMAIL_TO">; // in-app updates, see update.ts
  Variables: { userId: number; userEmail: string };
};

const app = new Hono<Env>();

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

// Verifies the Cloudflare Access JWT on every /api request and finds (or creates) the user whose email
// is in it. Cloudflare Access decides who may sign in; every record belongs to one user and every query
// below is limited to the signed-in user's records. Fails closed if not configured.
const userIds = new Map<string, number>(); // email -> user id, per isolate (ids never change)
const DEFAULT_ACCOUNT_TYPES = ["Debit", "Credit"];
const DEFAULT_CATEGORIES = [
  "Groceries", "Dining", "Shopping", "Transport", "Health",
  "Entertainment", "Bills", "Income", "Transfer", "Other",
];
/** Thrown when someone new signs in but the database already holds as many people as it is allowed to. */
class SignupsFull extends Error {}
const DEFAULT_MAX_USERS = 200;
async function userIdFor(db: D1Database, email: string, maxUsers = DEFAULT_MAX_USERS): Promise<number> {
  const key = email.toLowerCase();
  const known = userIds.get(key);
  if (known !== undefined) return known;
  const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind(key).first<{ id: number }>();
  let id = existing?.id;
  if (id === undefined) {
    // First visit. With open sign-up (anyone who can log in may use the app) the number of people is capped, so the
    // database cannot grow without limit. Existing people are never affected.
    const { n } = (await db.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>())!;
    if (n >= maxUsers) throw new SignupsFull();
    // Create the user with the default categories.
    const created = await db
      .prepare("INSERT INTO users (email) VALUES (?) ON CONFLICT(email) DO NOTHING RETURNING id")
      .bind(key)
      .first<{ id: number }>();
    id = created?.id ?? (await db.prepare("SELECT id FROM users WHERE email = ?").bind(key).first<{ id: number }>())!.id;
    await db.batch([
      ...DEFAULT_CATEGORIES.map((name) =>
        db.prepare("INSERT OR IGNORE INTO categories (user_id, name) VALUES (?, ?)").bind(id, name)
      ),
      ...DEFAULT_ACCOUNT_TYPES.map((name) =>
        db.prepare("INSERT OR IGNORE INTO account_types (user_id, name) VALUES (?, ?)").bind(id, name)
      ),
    ]);
  }
  userIds.set(key, id);
  return id;
}
const validEmail = (v: unknown): v is string => typeof v === "string" && v.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(v);
const maxUsersOf = (env: { MAX_USERS?: string }) => {
  const n = Number(env.MAX_USERS);
  return Number.isInteger(n) && n > 0 ? n : DEFAULT_MAX_USERS;
};
app.onError((err, c) => {
  if (err instanceof SignupsFull) return c.json({ error: "Sign-ups are full right now" }, 503);
  console.error(err);
  return c.json({ error: "Internal error" }, 500);
});
app.use("/api/*", async (c, next) => {
  if (c.env.DISABLE_AUTH === "true") {
    // Local development only. The X-Dev-User header lets tests act as another user.
    const email = c.req.header("X-Dev-User") ?? c.env.DEV_USER_EMAIL ?? "dev@example.com";
    if (!validEmail(email)) return c.json({ error: "Unauthorized" }, 401);
    c.set("userEmail", email.toLowerCase());
    c.set("userId", await userIdFor(c.env.DB, email, maxUsersOf(c.env)));
    return next();
  }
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
  let email: unknown;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: `https://${team}`, audience: aud });
    email = payload.email;
  } catch {
    return c.json({ error: "Unauthorized" }, 401);
  }
  // A token without an email (for example a service token) is not a person with an account.
  if (!validEmail(email)) return c.json({ error: "Unauthorized" }, 401);
  c.set("userEmail", email.toLowerCase());
  c.set("userId", await userIdFor(c.env.DB, email, maxUsersOf(c.env)));
  return next();
});
const isDate = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
};

app.get("/api/health", (c) => c.json({ ok: true }));
// The signed-in user.
app.get("/api/me", (c) => c.json({ email: c.get("userEmail") }));

// In-app updates. Only the person who set the copy up (UPDATE_ADMIN_EMAIL) may install; everyone may see the version.
const isUpdateAdmin = (c: { env: UpdateEnv; get: (k: "userEmail") => string }) =>
  updatesEnabled(c.env) && c.get("userEmail").toLowerCase() === (c.env.UPDATE_ADMIN_EMAIL ?? "").toLowerCase();
app.get("/api/update/status", (c) => c.json({ version: INSTALLED_VERSION, canUpdate: isUpdateAdmin(c), enabled: updatesEnabled(c.env) }));
// Installs the newest signed release (see update.ts). The body is ignored: what to install is decided by the signed
// release information, never by the caller.
app.post("/api/update", async (c) => {
  if (!isUpdateAdmin(c)) return c.json({ error: "Only the person who set this copy up can update it." }, 403);
  // A custom header cannot be sent by another website without the browser asking this server first.
  if (c.req.header("X-Update-Confirm") !== "1") return c.json({ error: "Missing confirmation." }, 400);
  try {
    return c.json(await runUpdate(c.env));
  } catch (e) {
    if (e instanceof UpdateError) return c.json({ error: e.message, migrated: e.migrated }, 502);
    console.error("update failed", e);
    return c.json({ error: "The update failed unexpectedly. Nothing else was changed." }, 500);
  }
});

// Categories
// "Uncategorized" is the label for rows without a category, so it cannot be a real category name.
const RESERVED_CATEGORY = "uncategorized";

app.get("/api/categories", async (c) => {
  // `uses` counts everything that points at the category, so the UI can warn before deleting.
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.name,
            (SELECT COUNT(*) FROM transactions t WHERE t.category_id = c.id)
          + (SELECT COUNT(*) FROM monthly_payments p WHERE p.category_id = c.id)
          + (SELECT COUNT(*) FROM income_sources s WHERE s.category_id = c.id) AS uses,
            (SELECT COUNT(*) FROM subcategories sc WHERE sc.category_id = c.id) AS subcategories
     FROM categories c WHERE c.user_id = ? ORDER BY c.name`
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});

app.post("/api/categories", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  if (name.toLowerCase() === RESERVED_CATEGORY) return c.json({ error: "That name is reserved" }, 400);
  try {
    const row = await c.env.DB.prepare(
      "INSERT INTO categories (user_id, name) VALUES (?, ?) RETURNING id, name"
    )
      .bind(c.get("userId"), name)
      .first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Category already exists" }, 409);
  }
});

app.patch("/api/categories/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  if (name.toLowerCase() === RESERVED_CATEGORY) return c.json({ error: "That name is reserved" }, 400);
  try {
    const res = await c.env.DB.prepare("UPDATE categories SET name = ? WHERE id = ? AND user_id = ?")
      .bind(name, Number(c.req.param("id")), c.get("userId"))
      .run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Category already exists" }, 409);
  }
});

// Transactions, monthly payments and income that use the category keep existing and become uncategorized.
app.delete("/api/categories/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM categories WHERE id = ? AND user_id = ?")
    .bind(Number(c.req.param("id")), c.get("userId"))
    .run();
  return c.body(null, 204);
});

// Subcategories: names listed under a category. They belong to the signed-in user through their category.
const subcategoryName = (v: unknown) => (typeof v === "string" && v.trim() && v.trim().length <= 100 ? v.trim() : null);
app.get("/api/categories/:id/subcategories", async (c) => {
  const categoryId = Number(c.req.param("id"));
  if (!Number.isInteger(categoryId) || !(await categoryExists(c.env.DB, categoryId, c.get("userId")))) {
    return c.json({ error: "Not found" }, 404);
  }
  const { results } = await c.env.DB.prepare(
    "SELECT id, category_id, name FROM subcategories WHERE category_id = ? AND user_id = ? ORDER BY name"
  )
    .bind(categoryId, c.get("userId"))
    .all();
  return c.json(results);
});
app.post("/api/categories/:id/subcategories", async (c) => {
  const categoryId = Number(c.req.param("id"));
  if (!Number.isInteger(categoryId) || !(await categoryExists(c.env.DB, categoryId, c.get("userId")))) {
    return c.json({ error: "Not found" }, 404);
  }
  const body = await c.req.json().catch(() => null);
  const name = subcategoryName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const row = await c.env.DB.prepare(
      "INSERT INTO subcategories (user_id, category_id, name) VALUES (?, ?, ?) RETURNING id, category_id, name"
    )
      .bind(c.get("userId"), categoryId, name)
      .first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Subcategory already exists" }, 409);
  }
});
app.patch("/api/subcategories/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = subcategoryName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const res = await c.env.DB.prepare("UPDATE subcategories SET name = ? WHERE id = ? AND user_id = ?")
      .bind(name, Number(c.req.param("id")), c.get("userId"))
      .run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Subcategory already exists" }, 409);
  }
});
app.delete("/api/subcategories/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM subcategories WHERE id = ? AND user_id = ?")
    .bind(Number(c.req.param("id")), c.get("userId"))
    .run();
  return c.body(null, 204);
});
// Forecast overrides: your own forecast for one category in one month. The page uses them for the
// current month, where "forecasted" is the forecast minus what is already real.
const isMonth = (v: unknown): v is string => typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const isKind = (v: unknown): v is "expense" | "income" => v === "expense" || v === "income";

app.get("/api/forecast-overrides", async (c) => {
  const month = c.req.query("month");
  if (!isMonth(month)) return c.json({ error: "Invalid month" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT o.kind, o.category_id, c.name AS category, o.forecast_cents
     FROM forecast_overrides o LEFT JOIN categories c ON c.id = o.category_id
     WHERE o.user_id = ? AND o.month = ?
     ORDER BY o.kind, c.name`
  )
    .bind(c.get("userId"), month)
    .all();
  return c.json(results);
});

// Sets (or replaces) the override for a month, kind and category. category_id null = Uncategorized.
app.put("/api/forecast-overrides", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (
    !b ||
    !isMonth(b.month) ||
    !isKind(b.kind) ||
    !(b.category_id === null || Number.isInteger(b.category_id)) ||
    !Number.isSafeInteger(b.forecast_cents) ||
    b.forecast_cents < 0
  ) {
    return c.json({ error: "Invalid forecast" }, 400);
  }
  if (b.category_id !== null && !(await categoryExists(c.env.DB, b.category_id, c.get("userId")))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  await c.env.DB.batch([
    c.env.DB.prepare("DELETE FROM forecast_overrides WHERE user_id = ? AND month = ? AND kind = ? AND category_id IS ?")
      .bind(c.get("userId"), b.month, b.kind, b.category_id),
    c.env.DB.prepare(
      "INSERT INTO forecast_overrides (user_id, month, kind, category_id, forecast_cents) VALUES (?, ?, ?, ?, ?)"
    ).bind(c.get("userId"), b.month, b.kind, b.category_id, b.forecast_cents),
  ]);
  return c.body(null, 204);
});

// Removes the override, so the calculated forecast applies again. Omit category_id for Uncategorized.
app.delete("/api/forecast-overrides", async (c) => {
  const month = c.req.query("month");
  const kind = c.req.query("kind");
  const raw = c.req.query("category_id");
  const categoryId = raw === undefined || raw === "" ? null : Number(raw);
  if (!isMonth(month) || !isKind(kind) || !(categoryId === null || Number.isInteger(categoryId))) {
    return c.json({ error: "Invalid forecast" }, 400);
  }
  await c.env.DB.prepare("DELETE FROM forecast_overrides WHERE user_id = ? AND month = ? AND kind = ? AND category_id IS ?")
    .bind(c.get("userId"), month, kind, categoryId)
    .run();
  return c.body(null, 204);
});

// Account types: the user's own list (Debit and Credit to start with) for the "Type" of a bank account.
const typeName = (v: unknown) => (typeof v === "string" && v.trim() && v.trim().length <= 100 ? v.trim() : null);
app.get("/api/account-types", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT t.id, t.name, (SELECT COUNT(*) FROM bank_accounts a WHERE a.type_id = t.id) AS uses
     FROM account_types t WHERE t.user_id = ? ORDER BY t.name`
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});
app.post("/api/account-types", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const row = await c.env.DB.prepare("INSERT INTO account_types (user_id, name) VALUES (?, ?) RETURNING id, name")
      .bind(c.get("userId"), name)
      .first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Account type already exists" }, 409);
  }
});
app.patch("/api/account-types/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeName(body?.name);
  if (!name) return c.json({ error: "Invalid name" }, 400);
  try {
    const res = await c.env.DB.prepare("UPDATE account_types SET name = ? WHERE id = ? AND user_id = ?")
      .bind(name, Number(c.req.param("id")), c.get("userId"))
      .run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Account type already exists" }, 409);
  }
});
// A type that bank accounts still use cannot be deleted.
app.delete("/api/account-types/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const used = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM bank_accounts WHERE type_id = ? AND user_id = ?")
    .bind(id, c.get("userId"))
    .first<{ n: number }>();
  if (used && used.n > 0) return c.json({ error: "Account type is in use", uses: used.n }, 409);
  await c.env.DB.prepare("DELETE FROM account_types WHERE id = ? AND user_id = ?").bind(id, c.get("userId")).run();
  return c.body(null, 204);
});
const accountTypeExists = async (db: D1Database, userId: number, id: number) =>
  (await db.prepare("SELECT 1 FROM account_types WHERE id = ? AND user_id = ?").bind(id, userId).first()) !== null;
// Bank accounts
app.get("/api/accounts", async (c) => {
  // `uses` counts everything that points at the account, so the UI can show why it cannot be deleted.
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, a.type_id, ty.name AS type, a.initial_balance_cents, a.statement_day,
            (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id)
          + (SELECT COUNT(*) FROM monthly_payments p WHERE p.account_id = a.id)
          + (SELECT COUNT(*) FROM income_sources s WHERE s.account_id = a.id) AS uses
     FROM bank_accounts a LEFT JOIN account_types ty ON ty.id = a.type_id
     WHERE a.user_id = ? ORDER BY a.name`
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});
// Day of the month the statement closes: a whole number from 1 to 31.
const isStatementDay = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 31;
// Opening balance in cents. Optional; may be negative.
const isCents = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
app.post("/api/accounts", async (c) => {
  const body = await c.req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
  if (body.initial_balance_cents != null && !isCents(body.initial_balance_cents)) {
    return c.json({ error: "Invalid initial balance" }, 400);
  }
  if (body.statement_day != null && !isStatementDay(body.statement_day)) {
    return c.json({ error: "Invalid statement day (1 to 31)" }, 400);
  }
  let typeId: number | null;
  if (body.type_id != null) {
    if (!Number.isInteger(body.type_id) || !(await accountTypeExists(c.env.DB, c.get("userId"), body.type_id))) {
      return c.json({ error: "Unknown account type" }, 400);
    }
    typeId = body.type_id;
  } else {
    // No type given: use "Debit" if the user still has it, otherwise their first type, otherwise none.
    const dflt = await c.env.DB.prepare(
      "SELECT id FROM account_types WHERE user_id = ? ORDER BY (lower(name) = 'debit') DESC, id LIMIT 1"
    )
      .bind(c.get("userId"))
      .first<{ id: number }>();
    typeId = dflt?.id ?? null;
  }
  try {
    const row = await c.env.DB.prepare(
      `INSERT INTO bank_accounts (user_id, name, initial_balance_cents, type_id, statement_day) VALUES (?, ?, ?, ?, ?)
       RETURNING id, name, type_id, initial_balance_cents, statement_day`
    )
      .bind(c.get("userId"), name, body.initial_balance_cents ?? 0, typeId, body.statement_day ?? null)
      .first();
    return c.json(row, 201);
  } catch {
    return c.json({ error: "Bank account already exists" }, 409);
  }
});
// Send the fields to change: `name`, `initial_balance_cents`, `type_id` and/or `statement_day` (null clears it).
app.patch("/api/accounts/:id", async (c) => {
  const body = await c.req.json().catch(() => null);
  if (!body || typeof body !== "object") return c.json({ error: "Invalid account" }, 400);
  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("name" in body) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) return c.json({ error: "Invalid name" }, 400);
    sets.push("name = ?");
    vals.push(name);
  }
  if ("initial_balance_cents" in body) {
    if (!isCents(body.initial_balance_cents)) return c.json({ error: "Invalid initial balance" }, 400);
    sets.push("initial_balance_cents = ?");
    vals.push(body.initial_balance_cents);
  }
  if ("type_id" in body) {
    if (
      body.type_id !== null &&
      (!Number.isInteger(body.type_id) || !(await accountTypeExists(c.env.DB, c.get("userId"), body.type_id)))
    ) {
      return c.json({ error: "Unknown account type" }, 400);
    }
    sets.push("type_id = ?");
    vals.push(body.type_id);
  }
  if ("statement_day" in body) {
    if (body.statement_day !== null && !isStatementDay(body.statement_day)) {
      return c.json({ error: "Invalid statement day (1 to 31)" }, 400);
    }
    sets.push("statement_day = ?");
    vals.push(body.statement_day);
  }
  if (sets.length === 0) return c.json({ error: "Nothing to change" }, 400);
  try {
    const res = await c.env.DB.prepare(`UPDATE bank_accounts SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`)
      .bind(...vals, Number(c.req.param("id")), c.get("userId"))
      .run();
    if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
    return c.body(null, 204);
  } catch {
    return c.json({ error: "Bank account already exists" }, 409);
  }
});
// An account that transactions, monthly payments or income still use cannot be deleted: those
// records need an account, and deleting it would orphan or destroy them.
app.delete("/api/accounts/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const used = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM transactions WHERE account_id = ?1 AND user_id = ?2) AS transactions,
            (SELECT COUNT(*) FROM monthly_payments WHERE account_id = ?1 AND user_id = ?2) AS monthly_payments,
            (SELECT COUNT(*) FROM income_sources WHERE account_id = ?1 AND user_id = ?2) AS income_sources`
  )
    .bind(id, c.get("userId"))
    .first<{ transactions: number; monthly_payments: number; income_sources: number }>();
  if (used && used.transactions + used.monthly_payments + used.income_sources > 0) {
    return c.json({ error: "Bank account is in use", uses: used }, 409);
  }
  await c.env.DB.prepare("DELETE FROM bank_accounts WHERE id = ? AND user_id = ?").bind(id, c.get("userId")).run();
  return c.body(null, 204);
});

// Balance per bank account: initial balance plus its transactions dated within [from, to].
// Both dates are optional (YYYY-MM-DD); without them every transaction counts.
app.get("/api/balances", async (c) => {
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  if ((from !== null && !isDate(from)) || (to !== null && !isDate(to))) {
    return c.json({ error: "Invalid date" }, 400);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.name, ty.name AS type, a.initial_balance_cents, a.statement_day,
            COALESCE(SUM(t.amount_cents), 0) AS transactions_cents,
            a.initial_balance_cents + COALESCE(SUM(t.amount_cents), 0) AS balance_cents
     FROM bank_accounts a
       LEFT JOIN account_types ty ON ty.id = a.type_id
       LEFT JOIN transactions t
         ON t.account_id = a.id
        AND (?1 IS NULL OR t.date >= ?1)
        AND (?2 IS NULL OR t.date <= ?2)
     WHERE a.user_id = ?3
     GROUP BY a.id, a.name, ty.name, a.initial_balance_cents, a.statement_day
     ORDER BY a.name`
  )
    .bind(from, to, c.get("userId"))
    .all();
  return c.json(results);
});

// Only the user's own accounts and categories count.
const accountExists = async (db: D1Database, id: number, userId: number) =>
  (await db.prepare("SELECT 1 FROM bank_accounts WHERE id = ? AND user_id = ?").bind(id, userId).first()) !== null;
const categoryExists = async (db: D1Database, id: number, userId: number) =>
  (await db.prepare("SELECT 1 FROM categories WHERE id = ? AND user_id = ?").bind(id, userId).first()) !== null;

// A subcategory must belong to the user and to the item's category.
const subcategoryMatches = async (db: D1Database, userId: number, id: number, categoryId: number) =>
  (await db
    .prepare("SELECT 1 FROM subcategories WHERE id = ? AND user_id = ? AND category_id = ?")
    .bind(id, userId, categoryId)
    .first()) !== null;
// For a new record: the subcategory to store, null for none, undefined when it is not valid.
async function newSubcategory(db: D1Database, userId: number, id: unknown, categoryId: number | null) {
  if (id == null) return null;
  if (!Number.isInteger(id) || categoryId === null) return undefined;
  return (await subcategoryMatches(db, userId, id as number, categoryId)) ? (id as number) : undefined;
}
// For an update: what to do with subcategory_id. `skip` leaves it alone, `value` sets it, `error` is a 400.
// Changing the category without sending a subcategory clears the old one (it belonged to the old category).
async function updatedSubcategory(
  db: D1Database,
  userId: number,
  table: "transactions" | "monthly_payments" | "income_sources",
  rowId: number,
  b: Record<string, unknown>
): Promise<{ skip: true } | { value: number | null } | { error: string }> {
  const hasSub = "subcategory_id" in b;
  const hasCat = "category_id" in b;
  if (!hasSub && !hasCat) return { skip: true };
  const existing = await db
    .prepare(`SELECT category_id, subcategory_id FROM ${table} WHERE id = ? AND user_id = ?`)
    .bind(rowId, userId)
    .first<{ category_id: number | null; subcategory_id: number | null }>();
  if (!existing) return { skip: true }; // the update itself will answer 404
  const category = hasCat ? (b.category_id as number | null) : existing.category_id;
  if (hasSub) {
    if (b.subcategory_id === null) return { value: null };
    if (!Number.isInteger(b.subcategory_id) || category === null) return { error: "Unknown subcategory" };
    return (await subcategoryMatches(db, userId, b.subcategory_id as number, category))
      ? { value: b.subcategory_id as number }
      : { error: "Unknown subcategory" };
  }
  return category !== existing.category_id && existing.subcategory_id !== null ? { value: null } : { skip: true };
}
// Every subcategory of the user, for the dropdowns.
app.get("/api/subcategories", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, category_id, name FROM subcategories WHERE user_id = ? ORDER BY name"
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});
// Transactions
// Optional filters: ?month=YYYY-MM or ?from=YYYY-MM-DD&to=YYYY-MM-DD (both included), ?category=<name> ("Uncategorized" matches no category),
// ?kind=expense|income, ?account_id=<id>, and ?limit=<1..500> (the newest ones).
app.get("/api/transactions", async (c) => {
  const month = c.req.query("month") ?? null;
  const category = c.req.query("category") ?? null;
  const kind = c.req.query("kind") ?? null;
  if (kind !== null && kind !== "expense" && kind !== "income") {
    return c.json({ error: "Invalid kind" }, 400);
  }
  if (month !== null && !/^\d{4}-\d{2}$/.test(month)) {
    return c.json({ error: "Invalid month" }, 400);
  }
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  if ((from !== null && !isDate(from)) || (to !== null && !isDate(to))) {
    return c.json({ error: "Invalid date range" }, 400);
  }
  const accountRaw = c.req.query("account_id") ?? null;
  const accountFilter = accountRaw === null ? null : Number(accountRaw);
  if (accountFilter !== null && !Number.isInteger(accountFilter)) return c.json({ error: "Invalid account_id" }, 400);
  // With account_id, balance=1 adds `balance_cents` (the account's balance after each transaction).
  const withBalance = c.req.query("balance") === "1";
  if (withBalance && accountFilter === null) return c.json({ error: "balance needs account_id" }, 400);
  const limitRaw = c.req.query("limit") ?? null;
  const limit = limitRaw === null ? 500 : Number(limitRaw);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) return c.json({ error: "Invalid limit" }, 400);
  const { results } = await c.env.DB.prepare(
    `SELECT t.id, t.date, t.amount_cents, t.description, t.category_id, t.suspicious,
            COALESCE(c.name, 'Uncategorized') AS category,
            t.subcategory_id, sc.name AS subcategory,
            t.account_id, a.name AS account
     FROM transactions t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN subcategories sc ON sc.id = t.subcategory_id
       LEFT JOIN bank_accounts a ON a.id = t.account_id
     WHERE (?1 IS NULL OR substr(t.date, 1, 7) = ?1)
       AND (?2 IS NULL OR COALESCE(c.name, 'Uncategorized') = ?2)
       AND (?3 IS NULL OR (${KIND_SQL}) = ?3)
       AND (?4 IS NULL OR t.date >= ?4)
       AND (?5 IS NULL OR t.date <= ?5)
       AND t.user_id = ?6
       AND (?7 IS NULL OR t.account_id = ?7)
     ORDER BY t.date DESC, t.id DESC LIMIT ?8`
  )
    .bind(month, category, kind, from, to, c.get("userId"), accountFilter, limit)
    .all<{ id: number; date: string }>();
  if (!withBalance) return c.json(results);
  // Balance after a transaction: the initial balance plus every transaction up to and including it
  // (by date, then id).
  const acct = await c.env.DB.prepare("SELECT initial_balance_cents AS initial FROM bank_accounts WHERE id = ? AND user_id = ?")
    .bind(accountFilter, c.get("userId"))
    .first<{ initial: number }>();
  if (!acct) return c.json(results.map((r) => ({ ...r, balance_cents: null })));
  const all = (
    await c.env.DB.prepare("SELECT id, amount_cents FROM transactions WHERE account_id = ? AND user_id = ? ORDER BY date, id")
      .bind(accountFilter, c.get("userId"))
      .all<{ id: number; amount_cents: number }>()
  ).results;
  const after = new Map<number, number>();
  let run = acct.initial;
  for (const t of all) after.set(t.id, (run += t.amount_cents));
  return c.json(results.map((r) => ({ ...r, balance_cents: after.get(r.id) ?? null })));
});

app.post("/api/transactions", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (
    !b ||
    !isDate(b.date) ||
    !Number.isInteger(b.amount_cents) ||
    !Number.isInteger(b.account_id) ||
    (b.description != null && typeof b.description !== "string") ||
    (b.category_id != null && !Number.isInteger(b.category_id)) ||
    (b.subcategory_id != null && !Number.isInteger(b.subcategory_id))
  ) {
    return c.json({ error: "Invalid transaction" }, 400);
  }
  if (!(await accountExists(c.env.DB, b.account_id, c.get("userId")))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  if (b.category_id != null) {
    const exists = await c.env.DB.prepare("SELECT 1 FROM categories WHERE id = ? AND user_id = ?")
      .bind(b.category_id, c.get("userId"))
      .first();
    if (!exists) return c.json({ error: "Unknown category" }, 400);
  }
  const subcategoryId = await newSubcategory(c.env.DB, c.get("userId"), b.subcategory_id, b.category_id ?? null);
  if (subcategoryId === undefined) return c.json({ error: "Unknown subcategory" }, 400);
  const row = await c.env.DB.prepare(
    `INSERT INTO transactions (user_id, date, amount_cents, description, category_id, account_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     RETURNING id, date, amount_cents, description, category_id, subcategory_id, account_id`
  )
    .bind(
      c.get("userId"),
      b.date,
      b.amount_cents,
      (b.description ?? "").trim().slice(0, 500),
      b.category_id ?? null,
      b.account_id,
      subcategoryId
    )
    .first();
  return c.json(row, 201);
});

// How much a category (or one of its subcategories) took in or paid out in each month or day, for the
// "Details" charts. Amounts are net (expenses negative, income positive). Only periods that have
// transactions are returned; the page fills in the empty ones.
// ?category_id=<id> (required) [&subcategory_id=<id>] [&period=month|day] [&from=YYYY-MM-DD] [&to=YYYY-MM-DD]
app.get("/api/category-flow", async (c) => {
  const userId = c.get("userId");
  const categoryId = Number(c.req.query("category_id"));
  const subRaw = c.req.query("subcategory_id") ?? null;
  const subcategoryId = subRaw === null ? null : Number(subRaw);
  const period = c.req.query("period") ?? "month";
  const from = c.req.query("from") ?? null;
  const to = c.req.query("to") ?? null;
  if (!Number.isInteger(categoryId) || (subcategoryId !== null && !Number.isInteger(subcategoryId))) {
    return c.json({ error: "Invalid category" }, 400);
  }
  if (period !== "month" && period !== "day") return c.json({ error: "Invalid period" }, 400);
  if ((from !== null && !isDate(from)) || (to !== null && !isDate(to))) return c.json({ error: "Invalid date range" }, 400);
  if (!(await categoryExists(c.env.DB, categoryId, userId))) return c.json({ error: "Not found" }, 404);
  if (subcategoryId !== null && !(await subcategoryMatches(c.env.DB, userId, subcategoryId, categoryId))) {
    return c.json({ error: "Not found" }, 404);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT substr(date, 1, ?1) AS period, SUM(amount_cents) AS total_cents, COUNT(*) AS transactions
     FROM transactions
     WHERE user_id = ?2 AND category_id = ?3
       AND (?4 IS NULL OR subcategory_id = ?4)
       AND (?5 IS NULL OR date >= ?5)
       AND (?6 IS NULL OR date <= ?6)
     GROUP BY period ORDER BY period`
  )
    .bind(period === "day" ? 10 : 7, userId, categoryId, subcategoryId, from, to)
    .all();
  return c.json(results);
});
// Loans: the user's own list (mortgage, car loan, ...). What is paid off is calculated by the page.
const LOAN_COLUMNS = "id, loan_type, lender, description, interest_rate_bp, initial_amount_cents, current_balance_cents, monthly_payment_cents, start_date, end_date";
const loanText = (max: number) => (v: unknown) =>
  typeof v === "string" && v.trim() !== "" && v.trim().length <= max ? v.trim() : undefined;
const LOAN_FIELDS: Record<string, (v: unknown) => string | number | null | undefined> = {
  loan_type: loanText(100),
  lender: loanText(200),
  description: (v) => (typeof v === "string" && v.trim().length <= 500 ? v.trim() : undefined),
  interest_rate_bp: (v) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10000 ? (v as number) : undefined),
  initial_amount_cents: (v) => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : undefined),
  current_balance_cents: (v) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : undefined),
  monthly_payment_cents: (v) => (Number.isSafeInteger(v) && (v as number) >= 0 ? (v as number) : undefined),
  start_date: (v) => (isDate(v) ? v : undefined),
  end_date: (v) => (v === null || isDate(v) ? (v as string | null) : undefined),
};
const OPTIONAL_LOAN_FIELDS = new Set(["end_date", "description", "monthly_payment_cents"]);
// The validated fields, or null if invalid. With requireAll=false only the sent fields are checked.
function parseLoan(b: any, requireAll: boolean): Record<string, string | number | null> | null {
  if (!b || typeof b !== "object") return null;
  const out: Record<string, string | number | null> = {};
  for (const [key, validate] of Object.entries(LOAN_FIELDS)) {
    if (!(key in b)) {
      if (requireAll && !OPTIONAL_LOAN_FIELDS.has(key)) return null;
      continue;
    }
    const v = validate(b[key]);
    if (v === undefined) return null;
    out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}
app.get("/api/loans", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${LOAN_COLUMNS} FROM loans WHERE user_id = ? ORDER BY loan_type COLLATE NOCASE, lender COLLATE NOCASE, id`
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});
app.post("/api/loans", async (c) => {
  const f = parseLoan(await c.req.json().catch(() => null), true);
  if (!f) return c.json({ error: "Invalid loan" }, 400);
  if (f.end_date != null && (f.end_date as string) < (f.start_date as string)) {
    return c.json({ error: "The end date is before the start date" }, 400);
  }
  const row = await c.env.DB.prepare(
    `INSERT INTO loans (user_id, loan_type, lender, description, interest_rate_bp, initial_amount_cents, current_balance_cents, monthly_payment_cents, start_date, end_date)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${LOAN_COLUMNS}`
  )
    .bind(c.get("userId"), f.loan_type, f.lender, f.description ?? "", f.interest_rate_bp, f.initial_amount_cents, f.current_balance_cents, f.monthly_payment_cents ?? 0, f.start_date, f.end_date ?? null)
    .first();
  return c.json(row, 201);
});
// Partial update: send only the fields to change.
app.patch("/api/loans/:id", async (c) => {
  const f = parseLoan(await c.req.json().catch(() => null), false);
  if (!f) return c.json({ error: "Invalid loan" }, 400);
  const id = Number(c.req.param("id"));
  const existing = await c.env.DB.prepare("SELECT start_date, end_date FROM loans WHERE id = ? AND user_id = ?")
    .bind(id, c.get("userId"))
    .first<{ start_date: string; end_date: string | null }>();
  if (!existing) return c.json({ error: "Not found" }, 404);
  const start = (f.start_date as string | undefined) ?? existing.start_date;
  const end = "end_date" in f ? (f.end_date as string | null) : existing.end_date;
  if (end !== null && end < start) return c.json({ error: "The end date is before the start date" }, 400);
  const keys = Object.keys(f); // fixed whitelist from LOAN_FIELDS, safe to interpolate
  await c.env.DB.prepare(`UPDATE loans SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND user_id = ?`)
    .bind(...keys.map((k) => f[k]), id, c.get("userId"))
    .run();
  return c.body(null, 204);
});
app.delete("/api/loans/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM loans WHERE id = ? AND user_id = ?")
    .bind(Number(c.req.param("id")), c.get("userId"))
    .run();
  return c.body(null, 204);
});
// A transfer between two of the user's own bank accounts is saved as two transactions in one batch: money
// leaves the "from" account (negative) and arrives in the "to" account (positive). Both are in the Transfer
// category, which the Expenses and Income tables leave out. The two rows are independent afterwards.
app.post("/api/transfers", async (c) => {
  const b = await c.req.json().catch(() => null);
  if (
    !b ||
    !isDate(b.date) ||
    !Number.isSafeInteger(b.amount_cents) ||
    b.amount_cents <= 0 ||
    !Number.isInteger(b.from_account_id) ||
    !Number.isInteger(b.to_account_id) ||
    !Number.isInteger(b.category_id) ||
    (b.description != null && typeof b.description !== "string") ||
    (b.subcategory_id != null && !Number.isInteger(b.subcategory_id))
  ) {
    return c.json({ error: "Invalid transfer" }, 400);
  }
  if (b.from_account_id === b.to_account_id) return c.json({ error: "Choose two different accounts" }, 400);
  const userId = c.get("userId");
  if (!(await accountExists(c.env.DB, b.from_account_id, userId)) || !(await accountExists(c.env.DB, b.to_account_id, userId))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  const category = await c.env.DB.prepare("SELECT name FROM categories WHERE id = ? AND user_id = ?")
    .bind(b.category_id, userId)
    .first<{ name: string }>();
  if (!category) return c.json({ error: "Unknown category" }, 400);
  if (category.name.trim().toLowerCase() !== "transfer") return c.json({ error: "A transfer needs the Transfer category" }, 400);
  const subcategoryId = await newSubcategory(c.env.DB, userId, b.subcategory_id, b.category_id);
  if (subcategoryId === undefined) return c.json({ error: "Unknown subcategory" }, 400);
  const description = (b.description ?? "").trim().slice(0, 500);
  const insert = c.env.DB.prepare(
    `INSERT INTO transactions (user_id, date, amount_cents, description, category_id, account_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     RETURNING id, date, amount_cents, description, category_id, subcategory_id, account_id`
  );
  const [out, into] = await c.env.DB.batch([
    insert.bind(userId, b.date, -b.amount_cents, description, b.category_id, b.from_account_id, subcategoryId),
    insert.bind(userId, b.date, b.amount_cents, description, b.category_id, b.to_account_id, subcategoryId),
  ]);
  return c.json({ from: out.results[0], to: into.results[0] }, 201);
});
// Which table an amount belongs to: negative is an expense. Positive (or zero) is income only in the Salary and
// Rewards categories (and Transfer, which the page leaves out of both tables); anywhere else, or with no category,
// it is a refund, subtracted from that category's expenses. Keep in step with kindOf() in src/client/transfer.ts.
const KIND_SQL = `CASE WHEN t.amount_cents < 0 THEN 'expense'
       WHEN lower(trim(c.name)) IN ('salary', 'rewards', 'transfer') THEN 'income'
       ELSE 'expense' END`;
// Totals per category, month and kind (see KIND_SQL).
// ?account_id=<id> limits it to one bank account, ?account_ids=1,2,3 to several (up to 500). With ?period=day the "month" field holds the day (YYYY-MM-DD) instead of YYYY-MM. With ?subcategories=1 every row also has a "subcategory" (its name, or null) and the totals are split by it.
app.get("/api/summary", async (c) => {
  const period = c.req.query("period") ?? "month";
  if (period !== "month" && period !== "day") return c.json({ error: "Invalid period" }, 400);
  const len = period === "day" ? 10 : 7;
  const accountParam = c.req.query("account_id") ?? null;
  const accountId = accountParam === null ? null : Number(accountParam);
  if (accountId !== null && !Number.isInteger(accountId)) return c.json({ error: "Invalid account_id" }, 400);
  const listParam = c.req.query("account_ids") ?? null;
  const accountIds = listParam === null ? null : listParam.split(",").map(Number);
  if (accountIds !== null && (accountIds.length === 0 || accountIds.length > 500 || !accountIds.every((n) => Number.isInteger(n) && n > 0))) {
    return c.json({ error: "Invalid account_ids" }, 400);
  }
  // The ids are validated whole numbers, so they are safe to write into the query; everything else is bound.
  const inList = accountIds === null ? "" : ` AND t.account_id IN (${accountIds.join(",")})`;
  const bySub = c.req.query("subcategories") === "1";
  const { results } = await c.env.DB.prepare(
    `SELECT COALESCE(c.name, 'Uncategorized') AS category,
            ${bySub ? "sc.name" : "NULL"} AS subcategory,
            substr(t.date, 1, ?1) AS month,
            ${KIND_SQL} AS kind,
            SUM(t.amount_cents) AS total_cents
     FROM transactions t LEFT JOIN categories c ON c.id = t.category_id${bySub ? " LEFT JOIN subcategories sc ON sc.id = t.subcategory_id" : ""}
     WHERE t.user_id = ?3 AND (?2 IS NULL OR t.account_id = ?2)${inList}
     GROUP BY category, subcategory, month, kind
     ORDER BY month, category`
  )
    .bind(len, accountId, c.get("userId"))
    .all();
  return c.json(results);
});
type ImportItem = {
  date: string;
  amount_cents: number;
  description: string;
  reference: string | null;
  category_id: number | null;
  subcategory_id: number | null;
  suspicious: boolean;
  account_id: number;
};

const MAX_IMPORT = 500;

function parseImportItem(x: any): ImportItem | null {
  if (
    !x ||
    !isDate(x.date) ||
    !Number.isInteger(x.amount_cents) ||
    typeof x.description !== "string" ||
    (x.reference != null && (typeof x.reference !== "string" || x.reference.length > 100)) ||
    (x.category_id != null && !Number.isInteger(x.category_id)) ||
    (x.subcategory_id != null && !Number.isInteger(x.subcategory_id)) ||
    typeof x.suspicious !== "boolean" ||
    !Number.isInteger(x.account_id)
  ) {
    return null;
  }
  return {
    date: x.date,
    amount_cents: x.amount_cents,
    description: x.description.trim().slice(0, 500),
    reference: x.reference ? x.reference.trim() || null : null,
    category_id: x.category_id ?? null,
    subcategory_id: x.subcategory_id ?? null,
    suspicious: x.suspicious,
    account_id: x.account_id,
  };
}

async function sendSuspiciousEmail(
  env: Env["Bindings"],
  userEmail: string,
  items: ImportItem[]
): Promise<{ sent: boolean; reason?: string }> {
  if (!env.RESEND_API_KEY || !env.SUSPICIOUS_EMAIL_TO) {
    return { sent: false, reason: "Email is not configured" };
  }
  // A user's transactions are only ever emailed to that user. With a verified sending domain
  // (EMAIL_FROM set) that is their own address. With Resend's sandbox sender, which can only deliver to
  // the Resend account's email, only the owner (SUSPICIOUS_EMAIL_TO) gets alerts.
  const to = env.EMAIL_FROM
    ? userEmail
    : userEmail === env.SUSPICIOUS_EMAIL_TO.toLowerCase()
      ? env.SUSPICIOUS_EMAIL_TO
      : null;
  if (!to) return { sent: false, reason: "Email alerts are not available for your account" };
  const lines = items.map(
    (t) =>
      `${t.date}  ${(t.amount_cents / 100).toFixed(2).padStart(10)}  ${t.description}` +
      (t.reference ? `  (ref ${t.reference})` : "")
  );
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM || "Financial Dashboard <onboarding@resend.dev>",
        to: [to],
        subject: `Financial Dashboard: ${items.length} suspicious transaction(s) to investigate`,
        text: `These transactions were flagged as suspicious during import:\n\n${lines.join("\n")}\n`,
      }),
    });
    if (!res.ok) return { sent: false, reason: `Email service returned ${res.status}` };
    return { sent: true };
  } catch {
    return { sent: false, reason: "Could not reach email service" };
  }
}

app.post("/api/transactions/import", async (c) => {
  const body = await c.req.json().catch(() => null);
  const list = body?.transactions;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_IMPORT) {
    return c.json({ error: `Provide 1 to ${MAX_IMPORT} transactions` }, 400);
  }
  const items: ImportItem[] = [];
  for (const x of list) {
    const item = parseImportItem(x);
    if (!item) return c.json({ error: "Invalid transaction in import" }, 400);
    items.push(item);
  }

  const { results: accts } = await c.env.DB.prepare("SELECT id FROM bank_accounts WHERE user_id = ?")
    .bind(c.get("userId"))
    .all<{ id: number }>();
  const validAccounts = new Set(accts.map((r) => r.id));
  if (items.some((t) => !validAccounts.has(t.account_id))) {
    return c.json({ error: "Unknown account" }, 400);
  }

  const { results: cats } = await c.env.DB.prepare("SELECT id FROM categories WHERE user_id = ?")
    .bind(c.get("userId"))
    .all<{ id: number }>();
  const validIds = new Set(cats.map((r) => r.id));
  if (items.some((t) => t.category_id != null && !validIds.has(t.category_id))) {
    return c.json({ error: "Unknown category" }, 400);
  }

  const { results: subs } = await c.env.DB.prepare("SELECT id, category_id FROM subcategories WHERE user_id = ?")
    .bind(c.get("userId"))
    .all<{ id: number; category_id: number }>();
  const subCategory = new Map(subs.map((r) => [r.id, r.category_id]));
  if (items.some((t) => t.subcategory_id != null && subCategory.get(t.subcategory_id) !== t.category_id)) {
    return c.json({ error: "Unknown subcategory" }, 400);
  }
  const stmt = c.env.DB.prepare(
    `INSERT OR IGNORE INTO transactions
       (user_id, date, amount_cents, description, category_id, reference, suspicious, account_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const results = await c.env.DB.batch(
    items.map((t) =>
      stmt.bind(
        c.get("userId"),
        t.date,
        t.amount_cents,
        t.description,
        t.category_id,
        t.reference,
        t.suspicious ? 1 : 0,
        t.account_id,
        t.subcategory_id
      )
    )
  );
  const inserted = items.filter((_, i) => (results[i].meta.changes ?? 0) > 0);
  const suspicious = inserted.filter((t) => t.suspicious);

  const email = suspicious.length
    ? await sendSuspiciousEmail(c.env, c.get("userEmail"), suspicious)
    : { sent: false, reason: "No suspicious transactions" };

  return c.json({
    imported: inserted.length,
    skipped_duplicates: items.length - inserted.length,
    suspicious: suspicious.length,
    email_sent: email.sent,
    email_note: email.reason ?? null,
  });
});

// Partial update of a saved transaction: send only the fields to change. The suspicious flag and the
// bank reference are not editable here.
app.patch("/api/transactions/:id", async (c) => {
  const b = await c.req.json().catch(() => null);
  const invalid = () => c.json({ error: "Invalid transaction" }, 400);
  if (!b || typeof b !== "object") return invalid();

  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("date" in b) {
    if (!isDate(b.date)) return invalid();
    sets.push("date = ?");
    vals.push(b.date);
  }
  if ("amount_cents" in b) {
    if (!Number.isInteger(b.amount_cents)) return invalid();
    sets.push("amount_cents = ?");
    vals.push(b.amount_cents);
  }
  if ("description" in b) {
    if (typeof b.description !== "string") return invalid();
    sets.push("description = ?");
    vals.push(b.description.trim().slice(0, 500));
  }
  if ("category_id" in b) {
    if (b.category_id !== null && !Number.isInteger(b.category_id)) return invalid();
    if (b.category_id !== null && !(await categoryExists(c.env.DB, b.category_id, c.get("userId")))) {
      return c.json({ error: "Unknown category" }, 400);
    }
    sets.push("category_id = ?");
    vals.push(b.category_id);
  }
  if ("account_id" in b) {
    if (!Number.isInteger(b.account_id)) return invalid();
    if (!(await accountExists(c.env.DB, b.account_id, c.get("userId")))) return c.json({ error: "Unknown account" }, 400);
    sets.push("account_id = ?");
    vals.push(b.account_id);
  }
  const sub = await updatedSubcategory(c.env.DB, c.get("userId"), "transactions", Number(c.req.param("id")), b);
  if ("error" in sub) return c.json({ error: sub.error }, 400);
  if ("value" in sub) {
    sets.push("subcategory_id = ?");
    vals.push(sub.value);
  }
  if (sets.length === 0) return invalid();

  const res = await c.env.DB.prepare(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`)
    .bind(...vals, Number(c.req.param("id")), c.get("userId"))
    .run();
  if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.body(null, 204);
});

app.delete("/api/transactions/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM transactions WHERE id = ? AND user_id = ?")
    .bind(Number(c.req.param("id")), c.get("userId"))
    .run();
  return c.body(null, 204);
});

// Monthly payments (recurring payments tracker)
app.get("/api/monthly-payments", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.account_id, a.name AS account, p.where_to, p.what_for,
            p.category_id, c.name AS category, p.subcategory_id, sc.name AS subcategory,
            p.amount_cents, p.frequency, p.start_date, p.end_date
     FROM monthly_payments p
       JOIN bank_accounts a ON a.id = p.account_id
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN subcategories sc ON sc.id = p.subcategory_id
     WHERE p.user_id = ?
     ORDER BY p.start_date, p.id`
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});

app.post("/api/monthly-payments", async (c) => {
  const b = await c.req.json().catch(() => null);
  const whereTo = typeof b?.where_to === "string" ? b.where_to.trim() : "";
  const whatFor = b?.what_for == null ? "" : b.what_for;
  if (
    !b ||
    !whereTo ||
    whereTo.length > 200 ||
    typeof whatFor !== "string" ||
    whatFor.length > 200 ||
    !Number.isInteger(b.account_id) ||
    !Number.isInteger(b.amount_cents) ||
    b.amount_cents <= 0 ||
    typeof b.frequency !== "string" ||
    !FREQUENCIES.includes(b.frequency) ||
    !isDate(b.start_date) ||
    (b.end_date != null && !isDate(b.end_date)) ||
    (b.category_id != null && !Number.isInteger(b.category_id)) ||
    (b.subcategory_id != null && !Number.isInteger(b.subcategory_id))
  ) {
    return c.json({ error: "Invalid monthly payment" }, 400);
  }
  if (b.end_date != null && b.end_date < b.start_date) {
    return c.json({ error: "The end date is before the start date" }, 400);
  }
  if (!(await accountExists(c.env.DB, b.account_id, c.get("userId")))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  if (b.category_id != null && !(await categoryExists(c.env.DB, b.category_id, c.get("userId")))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  const subcategoryId = await newSubcategory(c.env.DB, c.get("userId"), b.subcategory_id, b.category_id ?? null);
  if (subcategoryId === undefined) return c.json({ error: "Unknown subcategory" }, 400);
  const row = await c.env.DB.prepare(
    `INSERT INTO monthly_payments
       (user_id, account_id, where_to, what_for, amount_cents, frequency, start_date, end_date, category_id, subcategory_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING id, account_id, where_to, what_for, category_id, subcategory_id, amount_cents, frequency, start_date,
               end_date`
  )
    .bind(
      c.get("userId"),
      b.account_id,
      whereTo,
      whatFor.trim(),
      b.amount_cents,
      b.frequency,
      b.start_date,
      b.end_date ?? null,
      b.category_id ?? null,
      subcategoryId
    )
    .first();
  return c.json(row, 201);
});

// Partial update: send only the fields to change.
app.patch("/api/monthly-payments/:id", async (c) => {
  const b = await c.req.json().catch(() => null);
  const invalid = () => c.json({ error: "Invalid monthly payment" }, 400);
  if (!b || typeof b !== "object") return invalid();

  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("account_id" in b) {
    if (!Number.isInteger(b.account_id)) return invalid();
    if (!(await accountExists(c.env.DB, b.account_id, c.get("userId")))) return c.json({ error: "Unknown account" }, 400);
    sets.push("account_id = ?");
    vals.push(b.account_id);
  }
  if ("category_id" in b) {
    if (b.category_id !== null && !Number.isInteger(b.category_id)) return invalid();
    if (b.category_id !== null && !(await categoryExists(c.env.DB, b.category_id, c.get("userId")))) {
      return c.json({ error: "Unknown category" }, 400);
    }
    sets.push("category_id = ?");
    vals.push(b.category_id);
  }
  if ("where_to" in b) {
    const v = typeof b.where_to === "string" ? b.where_to.trim() : "";
    if (!v || v.length > 200) return invalid();
    sets.push("where_to = ?");
    vals.push(v);
  }
  if ("what_for" in b) {
    if (typeof b.what_for !== "string" || b.what_for.length > 200) return invalid();
    sets.push("what_for = ?");
    vals.push(b.what_for.trim());
  }
  if ("amount_cents" in b) {
    if (!Number.isInteger(b.amount_cents) || b.amount_cents <= 0) return invalid();
    sets.push("amount_cents = ?");
    vals.push(b.amount_cents);
  }
  if ("frequency" in b) {
    if (typeof b.frequency !== "string" || !FREQUENCIES.includes(b.frequency)) return invalid();
    sets.push("frequency = ?");
    vals.push(b.frequency);
  }
  if ("start_date" in b) {
    if (!isDate(b.start_date)) return invalid();
    sets.push("start_date = ?");
    vals.push(b.start_date);
  }
  if ("end_date" in b) {
    if (b.end_date !== null && !isDate(b.end_date)) return invalid();
    sets.push("end_date = ?");
    vals.push(b.end_date);
  }
  // The two dates are only compared when one of them is being changed, so other edits of a payment whose
  // dates were already inconsistent (an end before its start) still go through.
  if ("start_date" in b || "end_date" in b) {
    const existing = await c.env.DB.prepare("SELECT start_date, end_date FROM monthly_payments WHERE id = ? AND user_id = ?")
      .bind(Number(c.req.param("id")), c.get("userId"))
      .first<{ start_date: string | null; end_date: string | null }>();
    if (!existing) return c.json({ error: "Not found" }, 404);
    const start = "start_date" in b ? (b.start_date as string) : existing.start_date;
    const end = "end_date" in b ? (b.end_date as string | null) : existing.end_date;
    if (start && end && end < start) return c.json({ error: "The end date is before the start date" }, 400);
  }
  const sub = await updatedSubcategory(c.env.DB, c.get("userId"), "monthly_payments", Number(c.req.param("id")), b);
  if ("error" in sub) return c.json({ error: sub.error }, 400);
  if ("value" in sub) {
    sets.push("subcategory_id = ?");
    vals.push(sub.value);
  }
  if (sets.length === 0) return invalid();

  const res = await c.env.DB.prepare(`UPDATE monthly_payments SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`)
    .bind(...vals, Number(c.req.param("id")), c.get("userId"))
    .run();
  if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.body(null, 204);
});

app.delete("/api/monthly-payments/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM monthly_payments WHERE id = ? AND user_id = ?")
    .bind(Number(c.req.param("id")), c.get("userId"))
    .run();
  return c.body(null, 204);
});

// Expected income (who gets paid, by whom, how often)
const FREQUENCIES = ["weekly", "biweekly", "semimonthly", "monthly", "quarterly", "semiannual", "yearly", "biennial", "triennial"];

const text = (max: number) => (v: unknown) =>
  typeof v === "string" && v.trim() !== "" && v.trim().length <= max ? v.trim() : undefined;

// Field name -> validator returning the cleaned value, or undefined when invalid.
type IncomeValue = string | number | null;
const INCOME_FIELDS: Record<string, (v: unknown) => IncomeValue | undefined> = {
  who: text(100),
  where_from: text(200),
  frequency: (v) => (typeof v === "string" && FREQUENCIES.includes(v) ? v : undefined),
  amount_cents: (v) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : undefined),
  category_id: (v) => (v === null || Number.isInteger(v) ? (v as number | null) : undefined),
  start_date: (v) => (v === null || isDate(v) ? (v as string | null) : undefined),
  end_date: (v) => (v === null || isDate(v) ? (v as string | null) : undefined),
  account_id: (v) => (v === null || Number.isInteger(v) ? (v as number | null) : undefined),
  subcategory_id: (v) => (v === null || Number.isInteger(v) ? (v as number | null) : undefined),
};
const OPTIONAL_INCOME_FIELDS = new Set(["category_id", "subcategory_id", "start_date", "end_date", "account_id"]);

// Returns the validated fields, or null if invalid. With requireAll=false only the sent fields are checked.
function parseIncome(b: any, requireAll: boolean): Record<string, IncomeValue> | null {
  if (!b || typeof b !== "object") return null;
  const out: Record<string, IncomeValue> = {};
  for (const [key, validate] of Object.entries(INCOME_FIELDS)) {
    if (!(key in b)) {
      if (requireAll && !OPTIONAL_INCOME_FIELDS.has(key)) return null;
      continue;
    }
    const v = validate(b[key]);
    if (v === undefined) return null;
    out[key] = v;
  }
  return Object.keys(out).length ? out : null;
}

app.get("/api/income-sources", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.who, s.where_from, s.frequency, s.amount_cents, s.start_date, s.end_date, s.category_id,
            c.name AS category, s.subcategory_id, sc.name AS subcategory, s.account_id, a.name AS account
     FROM income_sources s
       LEFT JOIN categories c ON c.id = s.category_id
       LEFT JOIN subcategories sc ON sc.id = s.subcategory_id
       LEFT JOIN bank_accounts a ON a.id = s.account_id
     WHERE s.user_id = ?
     ORDER BY s.start_date, s.id`
  )
    .bind(c.get("userId"))
    .all();
  return c.json(results);
});

app.post("/api/income-sources", async (c) => {
  const f = parseIncome(await c.req.json().catch(() => null), true);
  if (!f) return c.json({ error: "Invalid income source" }, 400);
  const categoryId = (f.category_id ?? null) as number | null;
  if (categoryId !== null && !(await categoryExists(c.env.DB, categoryId, c.get("userId")))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  const accountId = (f.account_id ?? null) as number | null;
  if (accountId !== null && !(await accountExists(c.env.DB, accountId, c.get("userId")))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  const subcategoryId = await newSubcategory(c.env.DB, c.get("userId"), f.subcategory_id, categoryId);
  if (subcategoryId === undefined) return c.json({ error: "Unknown subcategory" }, 400);
  if (f.end_date != null && f.start_date != null && (f.end_date as string) < (f.start_date as string)) {
    return c.json({ error: "The end date is before the start date" }, 400);
  }
  const row = await c.env.DB.prepare(
    `INSERT INTO income_sources (user_id, who, where_from, frequency, amount_cents, category_id, subcategory_id, start_date, end_date, account_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     RETURNING id, who, where_from, frequency, amount_cents, category_id, subcategory_id, start_date, end_date, account_id`
  )
    .bind(c.get("userId"), f.who, f.where_from, f.frequency, f.amount_cents, categoryId, subcategoryId, f.start_date ?? null, f.end_date ?? null, accountId)
    .first();
  return c.json(row, 201);
});

// Partial update: send only the fields to change.
app.patch("/api/income-sources/:id", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const f = parseIncome(raw, false);
  if (!f) return c.json({ error: "Invalid income source" }, 400);
  // The subcategory is resolved against the category it will end up with.
  delete f.subcategory_id;
  const sub = await updatedSubcategory(c.env.DB, c.get("userId"), "income_sources", Number(c.req.param("id")), raw);
  if ("error" in sub) return c.json({ error: sub.error }, 400);
  if ("value" in sub) f.subcategory_id = sub.value;
  if (f.category_id != null && !(await categoryExists(c.env.DB, f.category_id as number, c.get("userId")))) {
    return c.json({ error: "Unknown category" }, 400);
  }
  if (f.account_id != null && !(await accountExists(c.env.DB, f.account_id as number, c.get("userId")))) {
    return c.json({ error: "Unknown account" }, 400);
  }
  // The two dates are only compared when one of them is being changed (as for recurring payments).
  if ("start_date" in f || "end_date" in f) {
    const existing = await c.env.DB.prepare("SELECT start_date, end_date FROM income_sources WHERE id = ? AND user_id = ?")
      .bind(Number(c.req.param("id")), c.get("userId"))
      .first<{ start_date: string | null; end_date: string | null }>();
    if (!existing) return c.json({ error: "Not found" }, 404);
    const start = "start_date" in f ? (f.start_date as string | null) : existing.start_date;
    const end = "end_date" in f ? (f.end_date as string | null) : existing.end_date;
    if (start && end && end < start) return c.json({ error: "The end date is before the start date" }, 400);
  }
  const keys = Object.keys(f); // fixed whitelist from INCOME_FIELDS, safe to interpolate
  const res = await c.env.DB.prepare(
    `UPDATE income_sources SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ? AND user_id = ?`
  )
    .bind(...keys.map((k) => f[k]), Number(c.req.param("id")), c.get("userId"))
    .run();
  if (!res.meta.changes) return c.json({ error: "Not found" }, 404);
  return c.body(null, 204);
});

app.delete("/api/income-sources/:id", async (c) => {
  await c.env.DB.prepare("DELETE FROM income_sources WHERE id = ? AND user_id = ?")
    .bind(Number(c.req.param("id")), c.get("userId"))
    .run();
  return c.body(null, 204);
});

export default app;
