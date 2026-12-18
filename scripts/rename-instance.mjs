// Gives a copy made by `npm run setup` a different first part of its address:
//   npm run rename-instance -- <name> <new-address-name>
// for example `npm run rename-instance -- irina budget` turns https://household-budget.NAME.workers.dev into
// https://budget.NAME.workers.dev. The address is the Worker's name, so the app is published again under the new name,
// with the same database (nothing is copied or lost). The login (Cloudflare Access) is created again for the new
// address with the same allowed people. The two secrets the app keeps (the updates token and the Resend key) belong to
// the old Worker and cannot be read back, so you are asked for them again. Only when everything works, and you agree,
// the old Worker and its old login are removed. Their data is in the database and is never touched.
// It needs their Cloudflare API token again (same permissions as at setup). Do it next to them, like the setup.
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
  offerEmail,
  offerUpdateToken,
  run,
  saveState,
  tokenUrl,
  validSubdomain,
  workerUrl,
  writeConfigFromState,
} from "./lib/cloudflare.mjs";
const say = (s = "") => console.log(s);
const step = (n, s) => say(`\n[${n}] ${s}`);
const die = (msg) => {
  console.error(`\n${msg}`);
  process.exit(1);
};
const [slug, wanted] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!slug || !wanted) {
  const names = readdirSync(INSTANCES_DIR).filter((f) => f.endsWith(".jsonc")).map((f) => f.replace(/\.jsonc$/, ""));
  die(`Usage: npm run rename-instance -- <name> <new-address-name>\nKnown copies: ${names.join(", ") || "none yet"}`);
}
if (!instanceExists(slug)) die(`No copy called "${slug}" in ${INSTANCES_DIR}/. Run npm run setup first.`);
const newName = wanted.toLowerCase();
if (!validSubdomain(newName)) die("Use only letters, digits and dashes for the address name.");
const state = loadState(slug);
const oldName = state.workerName ?? WORKER_NAME;
if (newName === oldName) die(`That copy already uses "${oldName}". Nothing to do.`);
if (!state.accountId || !state.subdomain || !state.databaseId || !state.appId) {
  die(`The saved settings of "${slug}" are incomplete. Run npm run setup again with the same email and name first (it fills in what is missing).`);
}
say(`Copy: ${slug} (${state.email})`);
say(`From: ${workerUrl(state.subdomain, oldName)}`);
say(`To:   ${workerUrl(state.subdomain, newName)}\n`);
say(`If they no longer have the token, they can make a new one with this link (their browser, logged in to their account):\n\n  ${tokenUrl()}\n`);
const token = cleanToken(await ask(`Paste the Cloudflare API token of ${state.email ?? slug} (it will not be shown): `, { hidden: true }));
if (!token) die("No token entered.");
const accounts = await cf(token, "GET", "/accounts").catch((e) => die(e.network ? `${e.message[0].toUpperCase()}${e.message.slice(1)}` : `The token was not accepted: ${e.message}`));
if (!accounts.some((a) => a.id === state.accountId)) die("This token belongs to a different Cloudflare account than the one set up for this copy. Nothing was changed.");
const accountId = state.accountId;
const env = { token, accountId };
const oldUrl = workerUrl(state.subdomain, oldName);
const newUrl = workerUrl(state.subdomain, newName);
const newHost = new URL(newUrl).host;

step(1, "Checking that the new name is free");
const scripts = await cf(token, "GET", `/accounts/${accountId}/workers/scripts`);
if (scripts.some((s) => s.id === newName)) die(`Their account already has a Worker called "${newName}". Choose another name, or remove that one first.`);
say("Free.");

step(2, "The login for the new address (the old one stays until the end)");
let app = (await cf(token, "GET", `/accounts/${accountId}/access/apps`)).find((a) => a.domain === newHost);
if (app) say("The login for the new address already exists.");
else {
  app = await cf(token, "POST", `/accounts/${accountId}/access/apps`, {
    name: "Financial Dashboard",
    domain: newHost,
    type: "self_hosted",
    session_duration: "24h",
    app_launcher_visible: true,
  });
  say("Created it.");
}
const oldPolicies = await cf(token, "GET", `/accounts/${accountId}/access/apps/${state.appId}/policies`);
const newPolicies = await cf(token, "GET", `/accounts/${accountId}/access/apps/${app.id}/policies`);
let copied = 0;
for (const p of oldPolicies) {
  if (newPolicies.some((n) => JSON.stringify(n.include ?? []) === JSON.stringify(p.include ?? []) && n.decision === p.decision)) continue;
  await cf(token, "POST", `/accounts/${accountId}/access/apps/${app.id}/policies`, {
    name: p.name,
    decision: p.decision,
    include: p.include ?? [],
    exclude: p.exclude ?? [],
    require: p.require ?? [],
    precedence: p.precedence ?? 1,
  });
  copied++;
}
say(`Copied ${copied} access rule(s): the same people can log in at the new address.`);

step(3, "Publishing the app under the new name");
const old = { workerName: state.workerName, aud: state.aud, appId: state.appId };
state.workerName = newName;
state.aud = app.aud;
state.appId = app.id;
saveState(slug, state); // from here on, a repeated run continues with the new name
writeConfigFromState(slug, state);
const config = configPath(slug);
await run("npm", ["run", "build"], { ...env, show: false });
await run("npx", ["wrangler", "d1", "migrations", "apply", DB_NAME, "--remote", "--config", config], env);
await run("npx", ["wrangler", "deploy", "--config", config], env);

step(4, "The two secrets the app keeps (they belong to the Worker, so they are needed again)");
if (state.updatesEnabled) {
  state.updatesEnabled = false;
  await offerUpdateToken({ slug, accountId, state });
}
if (state.suspiciousEmail) {
  const keep = state.suspiciousEmail;
  say(`Emails about suspicious transactions were on, to ${keep}. The Resend key has to be entered again.`);
  const on = await offerEmail({ slug, token, accountId, state });
  if (on) {
    writeConfigFromState(slug, state);
    await run("npx", ["wrangler", "deploy", "--config", config], env);
  } else {
    state.suspiciousEmail = keep; // still shown in the settings; add the key later with: npm run update-instance -- <name> --email
    saveState(slug, state);
  }
}

step(5, "Checking that the new address is protected");
let good = false;
try {
  const res = await fetch(`${newUrl}/api/me`, { redirect: "manual" });
  const where = res.headers.get("location") ?? "";
  good = (res.status === 302 || res.status === 301) && where.includes("cloudflareaccess.com");
  say(good ? "Anonymous visitors are sent to the login page. Good." : `Warning: expected a redirect to the login page but got HTTP ${res.status}.`);
} catch (e) {
  say(`Could not check (${e.message}).`);
}
say(`\nOpen ${newUrl} in a private window, log in with the emailed code, and check that their data is there.`);
const answer = (await ask(`Is it working, and may the old address (${oldUrl}) be removed now? Type yes to remove it, anything else to keep both for now: `)).toLowerCase();
if (answer !== "yes") {
  say(`\nKept the old address. Both work. Run this again later to remove the old one: it is removed with`);
  say(`  the Worker "${oldName}" and the Access application for ${new URL(oldUrl).host} in their Cloudflare dashboard.`);
  process.exit(0);
}
step(6, "Removing the old address");
await cf(token, "DELETE", `/accounts/${accountId}/workers/scripts/${oldName}`).catch((e) => say(`Could not remove the old Worker (${e.message}). Remove "${oldName}" in their dashboard (Workers & Pages).`));
await cf(token, "DELETE", `/accounts/${accountId}/access/apps/${old.appId}`).catch((e) => say(`Could not remove the old login (${e.message}). Remove it in Zero Trust > Access > Applications.`));
say(`\nDone. The app is now at:\n\n  ${newUrl}\n`);
say("Tell them the new address: bookmarks and the phone's Add to Home Screen link need to be made again, and they log in once more.");
process.exit(0);
