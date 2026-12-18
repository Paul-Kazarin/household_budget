// Installs the current version of the app into a copy made by `npm run setup`:
//   npm run update-instance -- <name> [--update-token] [--email]
// It needs the person's Cloudflare API token again (same permissions as at setup). It applies new database
// migrations, then publishes. If updates from the page are not on yet, it offers to switch them on
// (or, with --update-token, to replace the token the app uses for that). With --email it also sets up (or
// replaces) the Resend key and address for suspicious-transaction emails. Do it next to them, like the setup.
import { readdirSync } from "node:fs";
import {
  DB_NAME,
  INSTANCES_DIR,
  ask,
  cf,
  cleanToken,
  configPath,
  instanceExists,
  loadState,
  offerEmail,
  offerUpdateToken,
  run,
  tokenUrl,
  workerUrl,
  writeConfigFromState,
} from "./lib/cloudflare.mjs";
const die = (msg) => {
  console.error(`\n${msg}`);
  process.exit(1);
};
const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith("--"));
const forceUpdateToken = args.includes("--update-token");
const wantEmail = args.includes("--email");
if (!slug) {
  const names = readdirSync(INSTANCES_DIR).filter((f) => f.endsWith(".jsonc")).map((f) => f.replace(/\.jsonc$/, ""));
  die(`Usage: npm run update-instance -- <name> [--update-token] [--email]\nKnown copies: ${names.join(", ") || "none yet"}`);
}
if (!instanceExists(slug)) die(`No copy called "${slug}" in ${INSTANCES_DIR}/. Run npm run setup first.`);
const state = loadState(slug);
console.log(`If they no longer have the token, they can make a new one with this link (their browser, logged in to their account):\n\n  ${tokenUrl()}\n`);
const token = cleanToken(await ask(`Paste the Cloudflare API token of ${state.email ?? slug} (it will not be shown): `, { hidden: true }));
if (!token) die("No token entered.");
const accounts = await cf(token, "GET", "/accounts").catch((e) => die(e.network ? `${e.message[0].toUpperCase()}${e.message.slice(1)}` : `The token was not accepted: ${e.message}`));
if (!accounts.some((a) => a.id === state.accountId)) die("This token belongs to a different Cloudflare account than the one set up for this copy. Nothing was changed.");
const env = { token, accountId: state.accountId };
const config = configPath(slug);
if (wantEmail) await offerEmail({ slug, token, accountId: state.accountId, state });
writeConfigFromState(slug, state); // old copies pick up settings added since (such as the ones updates from the page need)
await run("npm", ["run", "build"], { ...env, show: false });
await run("npx", ["wrangler", "d1", "migrations", "apply", DB_NAME, "--remote", "--config", config], env);
await run("npx", ["wrangler", "deploy", "--config", config], env);
if (!state.updatesEnabled || forceUpdateToken) await offerUpdateToken({ slug, accountId: state.accountId, state });
console.log(`\nUpdated. Open ${workerUrl(state.subdomain, state.workerName)} and reload the page.`);
process.exit(0);
