// Installs the current version of the app into a copy made by `npm run setup`:
//   npm run update-instance -- <name>
// It needs the person's Cloudflare API token again (same permissions as at setup). It applies new database
// migrations, then publishes. Do it next to them, like the setup.
import { readdirSync } from "node:fs";
import { DB_NAME, INSTANCES_DIR, ask, cleanToken, cf, configPath, instanceExists, loadState, run } from "./lib/cloudflare.mjs";
const die = (msg) => {
  console.error(`\n${msg}`);
  process.exit(1);
};
let slug = process.argv[2];
if (!slug) {
  const names = readdirSync(INSTANCES_DIR).filter((f) => f.endsWith(".jsonc")).map((f) => f.replace(/\.jsonc$/, ""));
  die(`Usage: npm run update-instance -- <name>\nKnown copies: ${names.join(", ") || "none yet"}`);
}
if (!instanceExists(slug)) die(`No copy called "${slug}" in ${INSTANCES_DIR}/. Run npm run setup first.`);
const state = loadState(slug);
const token = cleanToken(await ask(`Paste the Cloudflare API token of ${state.email ?? slug} (it will not be shown): `, { hidden: true }));
if (!token) die("No token entered.");
const accounts = await cf(token, "GET", "/accounts").catch((e) => die(`The token was not accepted: ${e.message}`));
if (!accounts.some((a) => a.id === state.accountId)) die("This token belongs to a different Cloudflare account than the one set up for this copy. Nothing was changed.");
const env = { token, accountId: state.accountId };
const config = configPath(slug);
await run("npm", ["run", "build"], { ...env, show: false });
await run("npx", ["wrangler", "d1", "migrations", "apply", DB_NAME, "--remote", "--config", config], env);
await run("npx", ["wrangler", "deploy", "--config", config], env);
console.log(`\nUpdated. Open https://household-budget.${state.subdomain}.workers.dev and reload the page.`);
process.exit(0);
