// Sets up a separate copy of the app in someone else's Cloudflare account: their own database, their own
// Worker and their own login (Cloudflare Access). Run it on your computer while sitting next to them:
//   npm run setup
// The person creates a Cloudflare API token (a link is shown), pastes it here, and everything else is automatic.
// The token is only kept in memory and passed to wrangler through the environment; nothing about the person is
// written anywhere except instances/<name>.* on this computer (ids only, no secrets). Safe to run again: it
// picks up where it stopped and never creates anything twice.
import {
  DB_NAME,
  WORKER_NAME,
  ask,
  cleanToken,
  cf,
  configPath,
  instanceExists,
  loadState,
  offerEmail,
  offerUpdateToken,
  run,
  saveState,
  slugify,
  tokenUrl,
  validEmail,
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

say("Financial Dashboard: set up a copy in another person's Cloudflare account\n");
say("Before you start, the person needs:");
say("  - a Cloudflare account (free, https://dash.cloudflare.com/sign-up) they can log in to right now;");
say("  - Zero Trust switched on in it (free plan; https://one.dash.cloudflare.com/ asks for a team name,");
say("    and may ask for a card, which is not charged for up to 50 users).");

const email = (await ask("\nTheir email address (the one they will log in to the app with): ")).toLowerCase();
if (!validEmail(email)) die("That does not look like an email address.");
const slug = slugify((await ask(`A short name for this copy on your computer [${slugify(email.split("@")[0])}]: `)) || email.split("@")[0]);
if (!slug) die("Please give a name.");
let state = loadState(slug);
if (instanceExists(slug)) say(`\nFound an earlier run for "${slug}". Continuing where it stopped.`);
if (state.email && state.email !== email) die(`"${slug}" was set up for ${state.email}. Use another name.`);
state.email = email;

step(1, "A Cloudflare API token");
say("Ask them to open this link in a browser where they are logged in to THEIR Cloudflare account:\n");
say(`  ${tokenUrl()}\n`);
say("They click Continue to summary, then Create Token, and copy the token shown. If the link does not fill in the");
say("permissions, create a custom token with these (Account level, their account only):");
say("  Workers Scripts: Edit, D1: Edit, Access: Apps and Policies: Edit,\n  Access: Organizations, Identity Providers, and Groups: Read, Account Settings: Read.\n");
// Terminals can add invisible characters around pasted text (bracketed paste), which Cloudflare rejects as
// "Invalid request headers". Real tokens only contain letters, digits, dashes and underscores.
const token = cleanToken(await ask("Paste the token here (it will not be shown): ", { hidden: true }));
if (!token) die("No token entered.");
say(`Received a token of ${token.length} characters.`);

step(2, "Checking the token");
let accounts;
try {
  accounts = await cf(token, "GET", "/accounts");
} catch (e) {
  die(e.network ? `${e.message[0].toUpperCase()}${e.message.slice(1)}` : `The token was not accepted: ${e.message}\nCheck that it was copied completely and has the permissions above.`);
}
if (accounts.length === 0) die("The token cannot see any account. It needs Account Settings: Read for their account.");
let account = accounts[0];
if (accounts.length > 1) {
  accounts.forEach((a, i) => say(`  ${i + 1}. ${a.name}`));
  const pick = Number(await ask("Which account? Number: "));
  account = accounts[pick - 1];
  if (!account) die("Not a valid choice.");
}
const accountId = account.id;
say(`Account: ${account.name}`);
state.accountId = accountId;
saveState(slug, state);

step(3, "Their web address (workers.dev)");
let subdomain = null;
try {
  subdomain = (await cf(token, "GET", `/accounts/${accountId}/workers/subdomain`))?.subdomain ?? null;
} catch {
  subdomain = null;
}
if (!subdomain) {
  say("They have no workers.dev name yet. It becomes part of the address, like https://household-budget.NAME.workers.dev (the first part can be changed in the next question)");
  // Names are shared by every Cloudflare user, so a short first name is often taken: ask again instead of stopping.
  for (let attempt = 1; !subdomain; attempt++) {
    const wanted = (await ask("A name for them (letters, digits and dashes, e.g. first name and last initial): ")).toLowerCase();
    if (!validSubdomain(wanted)) {
      say("Use only letters, digits and dashes.");
    } else {
      try {
        subdomain = (await cf(token, "PUT", `/accounts/${accountId}/workers/subdomain`, { subdomain: wanted })).subdomain;
      } catch (e) {
        say(`"${wanted}" did not work: ${e.message}`);
        say("It is probably taken by someone else. Try another, for example with a number or a last name added.");
      }
    }
    if (!subdomain && attempt >= 5) die("Giving up after 5 tries. Run npm run setup again when you have a name in mind.");
  }
}
// The first part of the address. Most copies keep the default; a shorter one reads better ("budget").
const workerName = state.workerName ?? ((await ask(`The first part of their address [${WORKER_NAME}] (press Enter to keep it, or type for example budget): `)).toLowerCase() || WORKER_NAME);
if (!validSubdomain(workerName)) die("Use only letters, digits and dashes for the address.");
state.workerName = workerName;
const url = workerUrl(subdomain, workerName);
say(`Address: ${url}`);
state.subdomain = subdomain;
saveState(slug, state);

step(4, "Zero Trust (the login)");
let org;
try {
  org = await cf(token, "GET", `/accounts/${accountId}/access/organizations`);
} catch (e) {
  if (e.codes?.includes(10000)) {
    die(
      `The token is missing a permission (${e.message}).\n` +
        'It needs "Access: Organizations, Identity Providers, and Groups: Read". Create a new token with the link above,\n' +
        "or add that permission to this one (Cloudflare dashboard > My Profile > API Tokens > the token > Edit), then run this again."
    );
  }
  die(
    `Zero Trust is not ready in this account yet (${e.message}).\n` +
      "Ask them to open https://one.dash.cloudflare.com/, choose a team name and the Free plan, then run this again."
  );
}
const teamDomain = org?.auth_domain;
if (!teamDomain) die("Could not read the Zero Trust team name. Make sure Zero Trust is set up, then run this again.");
say(`Team: ${teamDomain}`);
state.teamDomain = teamDomain;
saveState(slug, state);

step(5, "The database");
let db = (await cf(token, "GET", `/accounts/${accountId}/d1/database?name=${DB_NAME}`)).find((d) => d.name === DB_NAME);
if (db) say(`Using the existing database ${DB_NAME}.`);
else {
  db = await cf(token, "POST", `/accounts/${accountId}/d1/database`, { name: DB_NAME });
  say(`Created the database ${DB_NAME}.`);
}
const databaseId = db.uuid;
state.databaseId = databaseId;
saveState(slug, state);
writeConfigFromState(slug, state);
const config = configPath(slug);
const env = { token, accountId };

step(6, "Creating the tables");
await run("npx", ["wrangler", "d1", "migrations", "apply", DB_NAME, "--remote", "--config", config], env);

step(7, "Building and publishing the app (first time, still locked)");
await run("npm", ["run", "build"], { ...env, show: false });
await run("npx", ["wrangler", "deploy", "--config", config], env);

step(8, "Login protection (Cloudflare Access)");
const domain = new URL(url).host;
let app = (await cf(token, "GET", `/accounts/${accountId}/access/apps`)).find((a) => a.domain === domain);
if (app) say("The login protection already exists.");
else {
  app = await cf(token, "POST", `/accounts/${accountId}/access/apps`, {
    name: "Financial Dashboard",
    domain,
    type: "self_hosted",
    session_duration: "24h",
    app_launcher_visible: true,
  });
  say("Created the login protection.");
}
const policies = await cf(token, "GET", `/accounts/${accountId}/access/apps/${app.id}/policies`);
if (policies.some((p) => JSON.stringify(p.include ?? []).includes(email))) say(`${email} is already allowed.`);
else {
  await cf(token, "POST", `/accounts/${accountId}/access/apps/${app.id}/policies`, {
    name: "Allowed users",
    decision: "allow",
    include: [{ email: { email } }],
    precedence: 1,
  });
  say(`Only ${email} is allowed to log in. More people can be added later in Zero Trust > Access > Applications.`);
}
state.aud = app.aud;
state.appId = app.id;
saveState(slug, state);

step(9, "Optional extras");
await offerEmail({ slug, token, accountId, state });

step(10, "Publishing the app with the login switched on");
writeConfigFromState(slug, state);
await run("npx", ["wrangler", "deploy", "--config", config], env);

step(11, "Checking that it is protected");
try {
  const res = await fetch(`${url}/api/me`, { redirect: "manual" });
  const where = res.headers.get("location") ?? "";
  if ((res.status === 302 || res.status === 301) && where.includes("cloudflareaccess.com")) say("Anonymous visitors are sent to the login page. Good.");
  else say(`Warning: expected a redirect to the login page but got HTTP ${res.status}. Open the address in a private window and check.`);
} catch (e) {
  say(`Could not check (${e.message}). Open the address in a private window.`);
}

step(12, "Updates from the page");
await offerUpdateToken({ slug, accountId, state });

say(`\nDone. ${workerName} is at:\n\n  ${url}\n`);
say(`Tell them to open it, enter ${email}, and type the code Cloudflare emails them.`);
say("\nFinally, ask them to delete the API token (Cloudflare dashboard > My Profile > API Tokens), unless you will");
say("update the app for them soon: updating needs a token again, and a new one is easy to make.");
say(`The settings for this copy are in ${config} on this computer. They contain ids, no passwords.`);
process.exit(0);
