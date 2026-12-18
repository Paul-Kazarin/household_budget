// Lets anyone sign up for a copy (or goes back to invited people only):
//   npm run signup-instance -- <name> open|invite
// A copy made by `npm run setup` lets in only the emails listed in its Cloudflare Access policy. With "open", an extra
// policy "Anyone who signs in" is added: whoever can log in with one of the application's login methods (the emailed
// one-time code, Google ...) may use the app, and the app creates their private account the first time they come.
// With "invite" that policy is removed again; the listed emails stay as they were. Which login methods are offered is
// set in Cloudflare (Zero Trust > Integrations > Identity providers, and the application's Login methods).
// Everybody's data lives in this copy's one database, kept apart by email. The Worker refuses new people after
// MAX_USERS accounts (200 unless that variable says otherwise). Needs the person's Cloudflare API token.
import { readdirSync } from "node:fs";
import {
  INSTANCES_DIR,
  ask,
  cf,
  cleanToken,
  instanceExists,
  loadState,
  saveState,
  setOpenSignup,
  tokenUrl,
} from "./lib/cloudflare.mjs";
const say = (s = "") => console.log(s);
const die = (msg) => {
  console.error(`\n${msg}`);
  process.exit(1);
};
const [slug, mode] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!slug || !["open", "invite"].includes(mode)) {
  const names = readdirSync(INSTANCES_DIR).filter((f) => f.endsWith(".jsonc")).map((f) => f.replace(/\.jsonc$/, ""));
  die(`Usage: npm run signup-instance -- <name> open|invite\nKnown copies: ${names.join(", ") || "none yet"}`);
}
if (!instanceExists(slug)) die(`No copy called "${slug}" in ${INSTANCES_DIR}/. Run npm run setup first.`);
const state = loadState(slug);
if (!state.accountId || !state.appId) die(`The saved settings of "${slug}" are incomplete. Run npm run setup again with the same email and name first.`);
say(`Copy: ${slug} (${state.email})`);
say(mode === "open" ? "After this, anyone who can log in may use the app.\n" : "After this, only the listed emails may use the app.\n");
say(`If they no longer have the token, they can make a new one with this link (their browser, logged in to their account):\n\n  ${tokenUrl()}\n`);
const token = cleanToken(await ask(`Paste the Cloudflare API token of ${state.email ?? slug} (it will not be shown): `, { hidden: true }));
if (!token) die("No token entered.");
const accounts = await cf(token, "GET", "/accounts").catch((e) => die(e.network ? `${e.message[0].toUpperCase()}${e.message.slice(1)}` : `The token was not accepted: ${e.message}`));
if (!accounts.some((a) => a.id === state.accountId)) die("This token belongs to a different Cloudflare account than the one set up for this copy. Nothing was changed.");
const result = await setOpenSignup(token, state.accountId, state.appId, mode === "open");
say(result === "unchanged" ? `Nothing to change: it was already ${mode === "open" ? "open" : "invite only"}.` : `Done: the "Anyone who signs in" policy was ${result}.`);
state.openSignup = mode === "open";
saveState(slug, state);
// Show which ways of logging in the application offers, because that is what new people will see.
try {
  const app = await cf(token, "GET", `/accounts/${state.accountId}/access/apps/${state.appId}`);
  const idps = await cf(token, "GET", `/accounts/${state.accountId}/access/identity_providers`);
  const allowed = app.allowed_idps?.length ? idps.filter((i) => app.allowed_idps.includes(i.id)) : idps;
  say(`\nLogin methods people will see: ${allowed.map((i) => `${i.name} (${i.type})`).join(", ") || "none found"}.`);
  if (app.auto_redirect_to_identity) say("Note: the application is set to go straight to one login method, so people will not get a choice. Turn off \"Instant Auth\" in the application's settings if you want the choice.");
} catch (e) {
  say(`(Could not list the login methods: ${e.message})`);
}
process.exit(0);
