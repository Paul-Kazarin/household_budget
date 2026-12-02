// Publishes a new version: node scripts/release.mjs <version> "note one" "note two" ...
//   npm run release -- 1.1.0 "Refunds are subtracted from expenses" "Wider dialogs"
// It bumps package.json, writes releases/latest.json (the notes, signed with your private key), commits both and
// tags the commit. It does not push or deploy: do that yourself after looking at the commit.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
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
const key = await crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
const payload = JSON.stringify({ version, published: new Date().toISOString().slice(0, 10), notes });
const sig = Buffer.from(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(payload))).toString("base64");
mkdirSync("releases", { recursive: true });
writeFileSync("releases/latest.json", JSON.stringify({ payload, signature: sig }, null, 2) + "\n");
pkg.version = version;
writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
git("add", "package.json", "releases/latest.json");
git("commit", "-m", `Release ${version}`);
git("tag", `v${version}`);
console.log(`Release ${version} committed and tagged v${version}. Next: npm run deploy && git push && git push --tags`);
