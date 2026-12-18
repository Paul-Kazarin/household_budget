// Makes the front page of a copy public (or private again):
//   npm run landing-instance -- <name> on|off
// A copy made by `npm run setup` is locked behind the Cloudflare login on every address, so a visitor sees the login
// first. With "on", only /app and /api are behind the login; the front page (/), its pictures and the user guide are
// open to everyone, with a Sign in / Sign up button that leads to /app/. With "off" the whole address is locked again.
// Cloudflare Access cannot change an application's paths in place without risk, so this creates the new application
// first (with the same allowed people), publishes the app with the new login settings, and only then removes the old
// application. With --open-signup it also lets anyone who can log in use the app (see signup-instance.mjs). Needs the person's Cloudflare API token (same permissions as at setup). Do it next to them.
import { readdirSync } from "node:fs";
import {
  DB_NAME,
  INSTANCES_DIR,
  WORKER_NAME,
  ask,
  cf,
  cleanToken,
  configPath,
  instanceExists,
  loadState,
  run,
  saveState,
  setOpenSignup,
  tokenUrl,
  workerUrl,
  writeConfigFromState,
} from "./lib/cloudflare.mjs";
const say = (s = "") => console.log(s);
const step = (n, s) => say(`\n[${n}] ${s}`);
const die = (msg) => {
  console.error(`\n${msg}`);
  process.exit(1);
};
const [slug, mode] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const openSignup = process.argv.includes("--open-signup");
if (!slug || !["on", "off"].includes(mode)) {
  const names = readdirSync(INSTANCES_DIR).filter((f) => f.endsWith(".jsonc")).map((f) => f.replace(/\.jsonc$/, ""));
  die(`Usage: npm run landing-instance -- <name> on|off [--open-signup]\nKnown copies: ${names.join(", ") || "none yet"}`);
}
if (!instanceExists(slug)) die(`No copy called "${slug}" in ${INSTANCES_DIR}/. Run npm run setup first.`);
const state = loadState(slug);
if (!state.accountId || !state.subdomain || !state.appId) die(`The saved settings of "${slug}" are incomplete. Run npm run setup again with the same email and name first.`);
const wantPublic = mode === "on";
if (Boolean(state.publicLanding) === wantPublic) die(`The front page of "${slug}" is already ${wantPublic ? "public" : "private"}. Nothing to do.`);
const url = workerUrl(state.subdomain, state.workerName ?? WORKER_NAME);
const host = new URL(url).host;
say(`Copy: ${slug} (${state.email})\nAddress: ${url}`);
say(wantPublic ? "After this, the front page is public; /app and /api stay behind the login.\n" : "After this, every page needs the login again.\n");
say(`If they no longer have the token, they can make a new one with this link (their browser, logged in to their account):\n\n  ${tokenUrl()}\n`);
const token = cleanToken(await ask(`Paste the Cloudflare API token of ${state.email ?? slug} (it will not be shown): `, { hidden: true }));
if (!token) die("No token entered.");
const accounts = await cf(token, "GET", "/accounts").catch((e) => die(e.network ? `${e.message[0].toUpperCase()}${e.message.slice(1)}` : `The token was not accepted: ${e.message}`));
if (!accounts.some((a) => a.id === state.accountId)) die("This token belongs to a different Cloudflare account than the one set up for this copy. Nothing was changed.");
const accountId = state.accountId;
const env = { token, accountId };
const base = `/accounts/${accountId}/access/apps`;

step(1, "The new login application");
const destinations = wantPublic
  ? [`${host}/app`, `${host}/app/*`, `${host}/api/*`].map((uri) => ({ type: "public", uri }))
  : [{ type: "public", uri: host }];
const body = { name: "Financial Dashboard", type: "self_hosted", session_duration: "24h", app_launcher_visible: true, destinations };
body.domain = wantPublic ? `${host}/app` : host; // "destinations" is the full list; "domain" is the primary one older API versions ask for
const created = await cf(token, "POST", base, body);
say(`Created ${wantPublic ? "an application for /app and /api" : "an application for the whole address"}.`);
const oldPolicies = await cf(token, "GET", `${base}/${state.appId}/policies`);
for (const p of oldPolicies) {
  await cf(token, "POST", `${base}/${created.id}/policies`, {
    name: p.name,
    decision: p.decision,
    include: p.include ?? [],
    exclude: p.exclude ?? [],
    require: p.require ?? [],
    precedence: p.precedence ?? 1,
  });
}
say(`Copied ${oldPolicies.length} access rule(s): the same people can log in.`);
if (openSignup) {
  await setOpenSignup(token, accountId, created.id, true);
  say("Open sign-up is on: anyone who can log in may use the app.");
  state.openSignup = true;
}

step(2, "Publishing the app with the new login settings");
const old = { appId: state.appId };
state.aud = created.aud;
state.appId = created.id;
state.publicLanding = wantPublic;
saveState(slug, state); // from here on, the new application is the copy's login
writeConfigFromState(slug, state);
const config = configPath(slug);
await run("npm", ["run", "build"], { ...env, show: false });
await run("npx", ["wrangler", "d1", "migrations", "apply", DB_NAME, "--remote", "--config", config], env);
await run("npx", ["wrangler", "deploy", "--config", config], env);

step(3, "Removing the old login application");
await cf(token, "DELETE", `${base}/${old.appId}`).catch((e) => say(`Could not remove the old application (${e.message}). Remove it in Zero Trust > Access > Applications.`));

step(4, "Checking");
const probe = async (path) => {
  try {
    const res = await fetch(`${url}${path}`, { redirect: "manual" });
    const where = res.headers.get("location") ?? "";
    return { status: res.status, login: where.includes("cloudflareaccess.com") };
  } catch (e) {
    return { status: 0, login: false, error: e.message };
  }
};
const front = await probe("/");
const app = await probe("/app/");
const api = await probe("/api/me");
say(`/        -> ${front.login ? "login page" : `open (HTTP ${front.status})`}`);
say(`/app/    -> ${app.login ? "login page" : `open (HTTP ${app.status})`}`);
say(`/api/me  -> ${api.login ? "login page" : `HTTP ${api.status}`}`);
const good = wantPublic ? !front.login && app.login && api.login : front.login && app.login && api.login;
say(good ? "\nAs expected." : "\nWarning: this is not what was expected. Open the address in a private window and check, and look at Zero Trust > Access > Applications.");
say(`\nDone. ${url}`);
process.exit(0);
