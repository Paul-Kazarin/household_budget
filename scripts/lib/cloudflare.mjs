// Small helpers shared by the setup and update scripts: Cloudflare API calls, prompts, instance config.
import { createInterface } from "node:readline";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

export const API = process.env.CF_API_BASE || "https://api.cloudflare.com/client/v4";
/** The default first part of the address (https://<worker name>.<their name>.workers.dev). A copy can have another one: state.workerName. */
export const WORKER_NAME = "household-budget";
export const DB_NAME = "budget-db";
export const INSTANCES_DIR = "instances";

/** "Sofia K." -> "sofia-k" (used for the instance file name). */
export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
/** Pasted text can carry invisible terminal codes (bracketed paste) that Cloudflare rejects. Real tokens are [A-Za-z0-9_-]. */
export const cleanToken = (s) => s.replace(/\x1b\[20[01]~/g, "").replace(/[^A-Za-z0-9_-]/g, "");
export const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const validSubdomain = (s) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(s);
export const workerUrl = (subdomain, workerName = WORKER_NAME) => `https://${workerName}.${subdomain}.workers.dev`;

/** The prefilled "create token" page: the user only has to click through it. */
export const TOKEN_PERMISSIONS = [
  { key: "workers_scripts", type: "edit" },
  { key: "d1", type: "edit" },
  { key: "access", type: "edit" },
  { key: "access_acct", type: "read" },
  { key: "account_settings", type: "read" },
];
const tokenLink = (permissions, name) =>
  "https://dash.cloudflare.com/profile/api-tokens?" +
  new URLSearchParams({ permissionGroupKeys: JSON.stringify(permissions), accountId: "*", zoneId: "all", name }).toString();
export const tokenUrl = () => tokenLink(TOKEN_PERMISSIONS, "Financial Dashboard setup");
/** The second, narrow token the app keeps (as a Worker secret) to install updates: it can only edit Workers. */
export const UPDATE_TOKEN_PERMISSIONS = [{ key: "workers_scripts", type: "edit" }];
export const updateTokenUrl = () => tokenLink(UPDATE_TOKEN_PERMISSIONS, "Financial Dashboard updates");

/** Contents of instances/<slug>.jsonc. Paths are relative to that file. Secrets never go in it. */
export function buildConfig({ accountId, databaseId, teamDomain, aud, adminEmail, suspiciousEmail, workerName = WORKER_NAME }) {
  return (
    JSON.stringify(
      {
        name: workerName,
        account_id: accountId,
        main: "../src/worker/index.ts",
        compatibility_date: "2025-01-01",
        assets: { directory: "../dist", not_found_handling: "single-page-application", run_worker_first: ["/api/*"] },
        vars: {
          SUSPICIOUS_EMAIL_TO: suspiciousEmail ?? "",
          ACCESS_TEAM_DOMAIN: teamDomain ?? "",
          ACCESS_AUD: aud ?? "",
          // What the in-app updater needs to know about itself (see src/worker/update.ts). The token is a secret, set separately.
          CF_ACCOUNT_ID: accountId,
          CF_SCRIPT_NAME: workerName,
          CF_DATABASE_ID: databaseId,
          UPDATE_ADMIN_EMAIL: adminEmail ?? "",
        },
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
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (e) {
    // The request never reached Cloudflare, so this is not about the token. On networks that inspect HTTPS (Zscaler)
    // Node does not trust the company certificate unless it is started with --use-system-ca.
    const code = e?.cause?.code ?? e?.code ?? "";
    const certProblem = /CERT|SELF_SIGNED|ISSUER/.test(code);
    const hint = certProblem
      ? "Your network inspects HTTPS and Node does not trust its certificate. Start the command again like this:\n  NODE_OPTIONS=--use-system-ca npm run setup"
      : /ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET/.test(code)
        ? "The internet connection (or a VPN or proxy) blocked the request. Check the connection and try again."
        : "If this computer is on a network that inspects HTTPS (Zscaler), start the command like this:\n  NODE_OPTIONS=--use-system-ca npm run setup";
    const err = new Error(`could not reach Cloudflare (${code || e.message}). ${hint}`);
    err.network = true;
    throw err;
  }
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

/** Writes instances/<slug>.jsonc from what is saved about the copy (so old copies pick up new settings). */
export function writeConfigFromState(slug, state) {
  writeConfig(slug, { accountId: state.accountId, databaseId: state.databaseId, teamDomain: state.teamDomain, aud: state.aud, adminEmail: state.email, suspiciousEmail: state.suspiciousEmail, workerName: state.workerName ?? WORKER_NAME });
}

/**
 * Optionally gives the app the narrow token it needs to install updates by itself, stored as a Worker secret in
 * the person's account (never on this computer). Returns true when updates from the page are now on.
 */
export async function offerUpdateToken({ slug, accountId, state, say = console.log }) {
  say("\nUpdates from the page (optional)");
  say("With a second, narrow token (it can only edit Workers) the app can install new versions when the person clicks");
  say("Update. Without it, you update with: npm run update-instance -- <name>. Link, to open in THEIR browser:\n");
  say(`  ${updateTokenUrl()}\n`);
  say('Permission: Workers Scripts: Edit (nothing else). Press Enter to skip.');
  const token = cleanToken(await ask("Paste the update token (it will not be shown): ", { hidden: true }));
  if (!token) return false;
  try {
    const v = await cf(token, "GET", "/user/tokens/verify");
    if (v.status !== "active") throw new Error(`status ${v.status}`);
    await cf(token, "PUT", `/accounts/${accountId}/workers/scripts/${state.workerName ?? WORKER_NAME}/secrets`, { name: "CF_API_TOKEN", text: token, type: "secret_text" });
  } catch (e) {
    say(`Could not store the update token: ${e.message}\nYou can try again later with: npm run update-instance -- <name> --update-token`);
    return false;
  }
  state.updatesEnabled = true;
  saveState(slug, state);
  say("Updates from the page are on.");
  return true;
}

export const RESEND_API = process.env.RESEND_API_BASE || "https://api.resend.com";

/**
 * Optionally switches on emails about suspicious imported transactions (Resend). The person needs a free Resend
 * account; its API key is stored as the Worker secret RESEND_API_KEY in their Cloudflare account (never on this
 * computer), and the address is saved in the copy's settings. Resend's sandbox sender can only deliver to the email
 * the Resend account was created with, so that is the address to give. A test email is sent first. The settings
 * file is rewritten here but only takes effect with the next publish, which the callers do afterwards.
 * Returns true when it is on.
 */
export async function offerEmail({ slug, token, accountId, state, say = console.log }) {
  say("\nEmails about suspicious transactions (optional)");
  say("When an imported file has transactions that look wrong (for example an unusual amount), the app can email an");
  say("alert. It needs a free Resend account (https://resend.com): create an API key there (permission: Sending access).");
  say("Resend's free sender can only deliver to the email address the Resend account was created with.");
  const to = (await ask("Email address for the alerts (the Resend account's email; Enter to skip): ")).toLowerCase();
  if (!to) return false;
  if (!validEmail(to)) {
    say("That does not look like an email address, so emails stay off.");
    return false;
  }
  const key = cleanToken(await ask("Paste the Resend API key (it will not be shown): ", { hidden: true }));
  if (!key) {
    say("No key entered, so emails stay off.");
    return false;
  }
  try {
    const res = await fetch(`${RESEND_API}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Financial Dashboard <onboarding@resend.dev>",
        to: [to],
        subject: "Financial Dashboard: email alerts are on",
        text: "This is a test. When an import contains suspicious transactions, you will get an email like this one.",
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(`Resend refused the test email (${res.status}${body?.message ? `: ${body.message}` : ""})`);
    }
    await cf(token, "PUT", `/accounts/${accountId}/workers/scripts/${state.workerName ?? WORKER_NAME}/secrets`, { name: "RESEND_API_KEY", text: key, type: "secret_text" });
  } catch (e) {
    say(`Emails stay off: ${e.message}`);
    say("Check the key and that the address is the one the Resend account was created with. You can try again with: npm run update-instance -- <name> --email");
    return false;
  }
  state.suspiciousEmail = to;
  saveState(slug, state);
  say(`A test email was sent to ${to}. Emails about suspicious transactions are on.`);
  return true;
}

/** Name of the Access policy that lets everyone who can log in use the app (open sign-up). */
export const OPEN_POLICY = "Anyone who signs in";
/**
 * Switches open sign-up on or off for an Access application. On: an extra "allow everyone" policy is added, so anybody
 * who can log in with one of the application's login methods (the one-time email code, Google and so on) gets in; the
 * people already listed stay as they are. Off: that policy is removed and only the listed emails get in again.
 * Returns what changed ("added", "removed" or "unchanged").
 */
export async function setOpenSignup(token, accountId, appId, open) {
  const base = `/accounts/${accountId}/access/apps/${appId}/policies`;
  const policies = await cf(token, "GET", base);
  const mine = policies.find((p) => p.name === OPEN_POLICY);
  if (open && !mine) {
    await cf(token, "POST", base, {
      name: OPEN_POLICY,
      decision: "allow",
      include: [{ everyone: {} }],
      precedence: Math.max(0, ...policies.map((p) => p.precedence ?? 0)) + 1,
    });
    return "added";
  }
  if (!open && mine) {
    await cf(token, "DELETE", `${base}/${mine.id}`);
    return "removed";
  }
  return "unchanged";
}
