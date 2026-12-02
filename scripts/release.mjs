// Publishes a new version: node scripts/release.mjs <version> "note one" "note two" ...
//   npm run release -- 1.1.0 "Refunds are subtracted from expenses" "Wider dialogs"
// It bumps package.json, builds the app, collects everything an installed copy needs (the Worker code, the page
// files and the database migrations) into releases/<version>/, lists every file with its SHA-256 in
// releases/latest.json and signs that list with your private key. Then it commits and tags. It does not push or
// deploy: do that yourself after looking at the commit.
import { execFileSync } from "node:child_process";
import { createHash, webcrypto as crypto } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, relative } from "node:path";

const REPO = "Paul-Kazarin/household_budget";
const [version, ...notes] = process.argv.slice(2);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const die = (msg) => {
  console.error(msg);
  process.exit(1);
};
if (!/^\d+\.\d+\.\d+$/.test(version ?? "")) die('Usage: npm run release -- <major.minor.patch> "note" ["note" ...]');
if (notes.length === 0) die("Give at least one note: what changed, in plain words for the user.");
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const parts = (v) => v.split(".").map(Number);
const [a, b] = [parts(version), parts(pkg.version)];
const first = !existsSync("releases/latest.json"); // the very first release may keep the version already in package.json
if (!(first && version === pkg.version) && !(a[0] > b[0] || (a[0] === b[0] && (a[1] > b[1] || (a[1] === b[1] && a[2] > b[2]))))) die(`${version} is not newer than the current ${pkg.version}.`);
if (git("status", "--porcelain") !== "") die("The working tree has uncommitted changes. Commit them first, so the release is exactly what you tested.");
const keyFile = process.env.RELEASE_KEY_FILE || join(homedir(), ".budget-release-key.json");
let privateJwk;
try {
  privateJwk = JSON.parse(readFileSync(keyFile, "utf8"));
} catch {
  die(`Cannot read the signing key at ${keyFile}. Create it once with: node scripts/make-release-key.mjs`);
}
const compat = /"compatibility_date"\s*:\s*"(\d{4}-\d{2}-\d{2})"/.exec(readFileSync("wrangler.jsonc", "utf8"))?.[1];
if (!compat) die("Could not read compatibility_date from wrangler.jsonc.");

const allFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? allFiles(join(dir, e.name)) : [join(dir, e.name)]));
const run = (cmd, args, env = {}) => execFileSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, ...env } });

const outDir = `releases/${version}`;
const restore = () => {
  git("checkout", "--", "package.json", "releases/latest.json");
  rmSync(outDir, { recursive: true, force: true });
};
try {
  // 1. The version number is part of both the page and the Worker, so bump it before building.
  pkg.version = version;
  writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
  run("npm", ["run", "build"]);
  const work = mkdtempSync(join(tmpdir(), "budget-release-"));
  run("npx", ["wrangler", "deploy", "--dry-run", "--outdir", work, "--config", "wrangler.jsonc"], { CLOUDFLARE_API_TOKEN: "dry-run" });

  // 2. Collect what an installed copy needs.
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(join(work, "index.js"), join(outDir, "worker.js"));
  cpSync("dist", join(outDir, "assets"), { recursive: true });
  cpSync("migrations", join(outDir, "migrations"), { recursive: true });
  rmSync(work, { recursive: true, force: true });

  // 3. List every file with its hash, then sign the list.
  const files = allFiles(outDir)
    .map((f) => {
      const bytes = readFileSync(f);
      return { path: relative(outDir, f).split("\\").join("/"), sha256: createHash("sha256").update(bytes).digest("hex"), size: statSync(f).size };
    })
    .sort((x, y) => x.path.localeCompare(y.path));
  const payload = JSON.stringify({
    version,
    published: new Date().toISOString().slice(0, 10),
    notes,
    base: `https://raw.githubusercontent.com/${REPO}/v${version}/releases/${version}`,
    mainModule: "worker.js",
    compatibilityDate: compat,
    files,
  });
  const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = Buffer.from(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(payload))).toString("base64");
  writeFileSync("releases/latest.json", JSON.stringify({ payload, signature: sig }, null, 2) + "\n");

  // 4. Commit and tag.
  git("add", "package.json", "releases");
  git("commit", "-m", `Release ${version}`);
  git("tag", `v${version}`);
} catch (e) {
  restore();
  die(`Release failed, nothing was committed: ${e.message}`);
}
console.log(`Release ${version} committed and tagged v${version}. Next: push first, then deploy:\n  git push origin main v${version}\n  npm run deploy`);
