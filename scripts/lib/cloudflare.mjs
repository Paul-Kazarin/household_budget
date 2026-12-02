// Small helpers shared by the setup and update scripts: Cloudflare API calls, prompts, instance config.
import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const API = process.env.CF_API_BASE || "https://api.cloudflare.com/client/v4";
export const WORKER_NAME = "household-budget";
export const DB_NAME = "budget-db";
export const INSTANCES_DIR = "instances";

/** "Sofia K." -> "sofia-k" (used for the instance file name). */
export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
/** Pasted text can carry invisible terminal codes (bracketed paste) that Cloudflare rejects. Real tokens are [A-Za-z0-9_-]. */
export const cleanToken = (s) => s.replace(/\x1b\[20[01]~/g, "").replace(/[^A-Za-z0-9_-]/g, "");
export const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const validSubdomain = (s) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s);
export const workerUrl = (subdomain) => `https://${WORKER_NAME}.${subdomain}.workers.dev`;

/** The prefilled "create token" page: the user only has to click through it. */
export const TOKEN_PERMISSIONS = [
  { key: "workers_scripts", type: "edit" },
  { key: "d1", type: "edit" },
  { key: "access", type: "edit" },
  { key: "access_acct", type: "read" },
  { key: "account_settings", type: "read" },
];
export const tokenUrl = () =>
  "https://dash.cloudflare.com/profile/api-tokens?" +
  new URLSearchParams({
    permissionGroupKeys: JSON.stringify(TOKEN_PERMISSIONS),
    accountId: "*",
    zoneId: "all",
    name: "Household Budget setup",
  }).toString();

/** Contents of instances/<slug>.jsonc. Paths are relative to that file. Secrets never go in it. */
export function buildConfig({ accountId, databaseId, teamDomain, aud }) {
  return (
    JSON.stringify(
      {
        name: WORKER_NAME,
        account_id: accountId,
        main: "../src/worker/index.ts",
        compatibility_date: "2025-01-01",
        assets: { directory: "../dist", not_found_handling: "single-page-application", run_worker_first: ["/api/*"] },
        vars: { SUSPICIOUS_EMAIL_TO: "", ACCESS_TEAM_DOMAIN: teamDomain ?? "", ACCESS_AUD: aud ?? "" },
        d1_databases: [{ binding: "DB", database_name: DB_NAME, database_id: databaseId, migrations_dir: "../migrations" }],
      },
      null,
      2
    ) + "\n"
  );
}

export const configPath = (slug) => `${INSTANCES_DIR}/${slug}.jsonc`;
export const statePath = (slug) => `${INSTANCES_DIR}/${slug}.state.json`;
export function loadState(slug) {
  try {
    return JSON.parse(readFileSync(statePath(slug), "utf8"));
  } catch {
    return {};
  }
}
export function saveState(slug, state) {
  mkdirSync(INSTANCES_DIR, { recursive: true });
  writeFileSync(statePath(slug), JSON.stringify(state, null, 2) + "\n");
}
export function writeConfig(slug, cfg) {
  mkdirSync(INSTANCES_DIR, { recursive: true });
  writeFileSync(configPath(slug), buildConfig(cfg));
}
export const instanceExists = (slug) => existsSync(configPath(slug));

/** Calls the Cloudflare API; returns `result` or throws an Error with Cloudflare's own message. */
export async function cf(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok || !json?.success) {
    const msg = json?.errors?.map((e) => `${e.message}${e.code ? ` (code ${e.code})` : ""}`).join("; ") || `HTTP ${res.status}`;
    const err = new Error(`${method} ${path}: ${msg}`);
    err.status = res.status;
    err.codes = (json?.errors ?? []).map((e) => e.code);
    throw err;
  }
  return json.result;
}

let rl = null;
const waiting = [];
const buffered = [];
let closed = false;
/** Asks one question on the terminal. With `hidden`, what is typed is not echoed (for tokens). */
export function ask(question, { hidden = false } = {}) {
  if (!rl) {
    rl = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
    rl.on("line", (line) => (waiting.length ? waiting.shift()(line) : buffered.push(line)));
    rl.on("close", () => {
      closed = true;
      while (waiting.length) waiting.shift()("");
    });
    const write = rl._writeToOutput?.bind(rl);
    rl._writeToOutput = (str) => {
      if (rl._hidden && process.stdin.isTTY) return; // swallow echoed characters
      write ? write(str) : process.stdout.write(str);
    };
  }
  process.stdout.write(question);
  rl._hidden = hidden;
  return new Promise((resolve) => {
    const done = (line) => {
      rl._hidden = false;
      if (hidden && process.stdin.isTTY) process.stdout.write("\n");
      resolve(line.trim());
    };
    if (buffered.length) done(buffered.shift());
    else if (closed) done("");
    else waiting.push(done);
  });
}

/** Runs a command with the user's token in its environment (never on the command line); resolves with its output. */
export function run(cmd, args, { token, accountId, show = true } = {}) {
  if (process.env.SETUP_DRY_RUN) {
    // Used by the tests: show what would run, run nothing.
    console.log(`[dry run] ${cmd} ${args.join(" ")}`);
    return Promise.resolve("");
  }
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: token,
        CLOUDFLARE_ACCOUNT_ID: accountId,
        NODE_OPTIONS: process.env.NODE_OPTIONS ?? "",
        WRANGLER_SEND_METRICS: "false",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    const take = (d) => {
      out += d;
      if (show) process.stdout.write(d);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(`${cmd} ${args.join(" ")} failed (exit ${code})`))));
  });
}
