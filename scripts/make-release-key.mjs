// One-time: creates the key pair that signs releases. The private key stays on your machine
// (default ~/.budget-release-key.json, readable by you only). The public key goes into src/client/releaseKey.ts.
// If the private key is lost, installed copies of the app cannot trust releases signed with a new one, so back it up.
import { webcrypto as crypto } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
const file = process.env.RELEASE_KEY_FILE || join(homedir(), ".budget-release-key.json");
if (existsSync(file)) {
  console.error(`${file} already exists. Delete it yourself if you really want a new key.`);
  process.exit(1);
}
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
const publicJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
writeFileSync(file, JSON.stringify(privateJwk), { mode: 0o600 });
console.log(`Private key written to ${file}. Back it up somewhere safe and never commit it.\n`);
console.log("Public key for src/client/releaseKey.ts:\n" + JSON.stringify({ kty: publicJwk.kty, crv: publicJwk.crv, x: publicJwk.x, y: publicJwk.y }, null, 2));
