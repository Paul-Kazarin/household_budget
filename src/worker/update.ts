import pkg from "../../package.json";
import { UPDATE_MANIFEST_URL, isNewer, parseBundle, parseRelease, verifyManifest, type Bundle, type SignedManifest } from "../client/updates";

/** The version of the code that is running, from package.json at build time. */
export const INSTALLED_VERSION: string = pkg.version;

/**
 * What the in-app updater needs. The token is a Worker secret limited to "Workers Scripts: Edit"; the rest are
 * plain variables written by `npm run setup`. Without them, updating from the page is simply switched off.
 */
export type UpdateEnv = {
  DB: D1Database;
  CF_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  CF_SCRIPT_NAME?: string;
  CF_DATABASE_ID?: string;
  UPDATE_ADMIN_EMAIL?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
  SUSPICIOUS_EMAIL_TO?: string;
  /** Only for tests: other servers to talk to. */
  CF_API_BASE?: string;
  UPDATE_MANIFEST_URL?: string;
  UPDATE_RAW_ORIGIN?: string;
};

export const updatesEnabled = (env: UpdateEnv) =>
  Boolean(env.CF_API_TOKEN && env.CF_ACCOUNT_ID && env.CF_SCRIPT_NAME && env.CF_DATABASE_ID && env.UPDATE_ADMIN_EMAIL);

export class UpdateError extends Error {
  constructor(
    message: string,
    /** Whether database changes were already made when it failed. */
    public readonly migrated: string[] = []
  ) {
    super(message);
  }
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256Hex = async (data: ArrayBuffer | Uint8Array) => hex(await crypto.subtle.digest("SHA-256", data as ArrayBuffer));
const toBase64 = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/**
 * Splits a migration file into statements: on semicolons outside quotes and comments. Triggers (which contain
 * semicolons inside BEGIN ... END) are refused rather than guessed at.
 */
export function splitSql(sql: string): string[] {
  const out: string[] = [];
  let cur = "";
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "-" && sql[i + 1] === "-") {
      while (i < sql.length && sql[i] !== "\n") i++;
    } else if (c === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end < 0 ? sql.length : end + 2;
    } else if (c === "'" || c === '"' || c === "`") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === c && sql[j + 1] === c) j += 2;
        else if (sql[j] === c) break;
        else j++;
      }
      cur += sql.slice(i, j + 1);
      i = j + 1;
    } else if (c === ";") {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
      i++;
    } else {
      cur += c;
      i++;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  if (out.some((s) => /^\s*CREATE\s+(TEMP(ORARY)?\s+)?TRIGGER\b/i.test(s))) throw new Error("Triggers are not supported in migrations");
  return out;
}

/** Names of the migrations already applied, as recorded by wrangler (`d1_migrations`). */
export async function appliedMigrations(db: D1Database): Promise<Set<string>> {
  await db
    .prepare("CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)")
    .run();
  const { results } = await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>();
  return new Set(results.map((r) => r.name));
}

/** Applies each migration as one atomic batch, together with its record in `d1_migrations`. Returns the names applied. */
export async function applyMigrations(db: D1Database, migrations: { name: string; sql: string }[]): Promise<string[]> {
  const done: string[] = [];
  for (const m of [...migrations].sort((a, b) => a.name.localeCompare(b.name))) {
    const statements = splitSql(m.sql).map((s) => db.prepare(s));
    try {
      // Table rebuilds drop and recreate tables that other tables point to: check foreign keys at the end instead.
      await db.batch([db.prepare("PRAGMA defer_foreign_keys = true"), ...statements, db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(m.name)]);
    } catch (e) {
      throw new UpdateError(`Database change ${m.name} failed: ${(e as Error).message}. Nothing from it was kept.`, done);
    }
    done.push(m.name);
  }
  return done;
}

const MIME: Record<string, string> = {
  html: "text/html",
  js: "application/javascript",
  mjs: "application/javascript",
  css: "text/css",
  json: "application/json",
  svg: "image/svg+xml",
  png: "image/png",
  ico: "image/x-icon",
  txt: "text/plain",
  map: "application/json",
};
const extOf = (path: string) => path.slice(path.lastIndexOf(".") + 1).toLowerCase();

/** The hash Cloudflare wants for an asset: first 32 hex characters of SHA-256 over the base64 text plus the extension. */
export const assetHash = async (bytes: Uint8Array, path: string) =>
  (await sha256Hex(new TextEncoder().encode(toBase64(bytes) + extOf(path)))).slice(0, 32);

type Api = (method: string, path: string, body?: BodyInit, headers?: Record<string, string>) => Promise<{ result: any }>;
function apiFor(env: UpdateEnv): Api {
  const base = env.CF_API_BASE ?? "https://api.cloudflare.com/client/v4";
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, { method, body, headers: { Authorization: `Bearer ${env.CF_API_TOKEN}`, ...headers } });
    const json = (await res.json().catch(() => null)) as { success?: boolean; result?: unknown; errors?: { message: string }[] } | null;
    if (!res.ok || !json?.success) {
      throw new UpdateError(`Cloudflare refused the update (${path.split("/").slice(-1)[0]}): ${json?.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`}`);
    }
    return { result: json.result };
  };
}

const RAW_ORIGIN = "https://raw.githubusercontent.com";
async function download(env: UpdateEnv, url: string): Promise<Uint8Array> {
  const res = await fetch(env.UPDATE_RAW_ORIGIN ? env.UPDATE_RAW_ORIGIN + url.slice(RAW_ORIGIN.length) : url);
  if (!res.ok) throw new UpdateError(`Could not download part of the update (${res.status}).`);
  return new Uint8Array(await res.arrayBuffer());
}

/** What the newest published release is, verified, or an UpdateError saying why not. */
export async function fetchLatest(env: UpdateEnv): Promise<{ bundle: Bundle; notes: string[] }> {
  let manifest: SignedManifest;
  try {
    const res = await fetch(`${env.UPDATE_MANIFEST_URL ?? UPDATE_MANIFEST_URL}?t=${Date.now()}`);
    if (!res.ok) throw new Error(String(res.status));
    manifest = (await res.json()) as SignedManifest;
  } catch {
    throw new UpdateError("Could not reach the update server. Try again later.");
  }
  if (typeof manifest?.payload !== "string" || typeof manifest?.signature !== "string" || !(await verifyManifest(manifest))) {
    throw new UpdateError("The update information could not be verified, so nothing was installed.");
  }
  const release = parseRelease(manifest.payload);
  const bundle = parseBundle(manifest.payload);
  if (!release || !bundle) throw new UpdateError("This release cannot be installed from the page. Ask the person who set the app up.");
  return { bundle, notes: release.notes };
}

/** Uploads the new assets and the new code as one deployment. */
async function publish(env: UpdateEnv, bundle: Bundle, files: Map<string, Uint8Array>) {
  const api = apiFor(env);
  const account = `/accounts/${env.CF_ACCOUNT_ID}`;
  const script = `${account}/workers/scripts/${env.CF_SCRIPT_NAME}`;

  // 1. Assets: tell Cloudflare what the site consists of, upload what it does not have yet.
  const assets = bundle.files.filter((f) => f.path.startsWith("assets/"));
  const manifest: Record<string, { hash: string; size: number }> = {};
  const byHash = new Map<string, { path: string; bytes: Uint8Array }>();
  for (const f of assets) {
    const bytes = files.get(f.path)!;
    const hash = await assetHash(bytes, f.path);
    manifest["/" + f.path.slice("assets/".length)] = { hash, size: bytes.length };
    byHash.set(hash, { path: f.path, bytes });
  }
  const session = (await api("POST", `${script}/assets-upload-session`, JSON.stringify({ manifest }), { "Content-Type": "application/json" })).result as {
    jwt: string;
    buckets?: string[][];
  };
  let completion = session.jwt;
  for (const bucket of session.buckets ?? []) {
    const form = new FormData();
    for (const hash of bucket) {
      const f = byHash.get(hash);
      if (!f) throw new UpdateError("Cloudflare asked for a file that is not part of this release.");
      form.append(hash, new Blob([toBase64(f.bytes)], { type: MIME[extOf(f.path)] ?? "application/octet-stream" }), hash);
    }
    const res = await fetch(`${env.CF_API_BASE ?? "https://api.cloudflare.com/client/v4"}${account}/workers/assets/upload?base64=true`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.jwt}` },
      body: form,
    });
    const json = (await res.json().catch(() => null)) as { success?: boolean; result?: { jwt?: string }; errors?: { message: string }[] } | null;
    if (!res.ok || !json?.success) throw new UpdateError(`Cloudflare refused an uploaded file: ${json?.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`}`);
    if (json.result?.jwt) completion = json.result.jwt;
  }

  // 2. The code, with the assets attached. Secrets (the update token itself) are kept; plain variables are written again.
  const plain: Record<string, string | undefined> = {
    ACCESS_TEAM_DOMAIN: env.ACCESS_TEAM_DOMAIN,
    ACCESS_AUD: env.ACCESS_AUD,
    SUSPICIOUS_EMAIL_TO: env.SUSPICIOUS_EMAIL_TO,
    CF_ACCOUNT_ID: env.CF_ACCOUNT_ID,
    CF_SCRIPT_NAME: env.CF_SCRIPT_NAME,
    CF_DATABASE_ID: env.CF_DATABASE_ID,
    UPDATE_ADMIN_EMAIL: env.UPDATE_ADMIN_EMAIL,
  };
  const metadata = {
    main_module: bundle.mainModule,
    compatibility_date: bundle.compatibilityDate,
    assets: { jwt: completion, config: { not_found_handling: "single-page-application", run_worker_first: ["/api/*"] } },
    bindings: [
      { type: "d1", name: "DB", id: env.CF_DATABASE_ID },
      ...Object.entries(plain).map(([name, text]) => ({ type: "plain_text", name, text: text ?? "" })),
    ],
    keep_bindings: ["secret_text"],
  };
  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append(bundle.mainModule, new Blob([files.get(bundle.mainModule)!.slice().buffer as ArrayBuffer], { type: "application/javascript+module" }), bundle.mainModule);
  await api("PUT", script, form);
  // Keep the workers.dev address on (an upload through the API does not always keep it).
  await api("POST", `${script}/subdomain`, JSON.stringify({ enabled: true, previews_enabled: false }), { "Content-Type": "application/json" }).catch(() => undefined);
}

export type UpdateResult = { from: string; to: string; migrations: string[]; restorePoint: string };

/**
 * Installs the newest verified release: checks everything first, then applies new database changes, then
 * publishes. Nothing is touched if the signature, a file hash or a download is wrong.
 */
export async function runUpdate(env: UpdateEnv): Promise<UpdateResult> {
  if (!updatesEnabled(env)) throw new UpdateError("Updating from the page is not switched on for this copy.");
  const { bundle } = await fetchLatest(env);
  if (!isNewer(bundle.version, INSTALLED_VERSION)) throw new UpdateError(`You already have the newest version (${INSTALLED_VERSION}).`);

  // Download and check every file before changing anything. Only database changes not yet applied are fetched.
  const applied = await appliedMigrations(env.DB);
  const wanted = bundle.files.filter((f) => !f.path.startsWith("migrations/") || !applied.has(f.path.slice("migrations/".length)));
  const files = new Map<string, Uint8Array>();
  for (const f of wanted) {
    const bytes = await download(env, `${bundle.base}/${f.path}`);
    if (bytes.length !== f.size || (await sha256Hex(bytes)) !== f.sha256) {
      throw new UpdateError(`A downloaded file does not match the signed list (${f.path}), so nothing was installed.`);
    }
    files.set(f.path, bytes);
  }
  const pending = wanted
    .filter((f) => f.path.startsWith("migrations/") && f.path.endsWith(".sql"))
    .map((f) => ({ name: f.path.slice("migrations/".length), sql: new TextDecoder().decode(files.get(f.path)!) }));
  for (const m of pending) splitSql(m.sql); // refuse unreadable migrations before touching anything

  // D1 keeps 30 days of history: this time is what to restore to if the update must be undone.
  const restorePoint = new Date().toISOString();
  const migrations = await applyMigrations(env.DB, pending);
  try {
    await publish(env, bundle, files);
  } catch (e) {
    const err = e as Error;
    throw new UpdateError(
      `${err.message}${migrations.length ? ` The database was already changed (${migrations.join(", ")}); the old version keeps working with it.` : ""}`,
      migrations
    );
  }
  return { from: INSTALLED_VERSION, to: bundle.version, migrations, restorePoint };
}
