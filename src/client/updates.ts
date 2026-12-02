import { RELEASE_PUBLIC_KEY } from "./releaseKey";

/**
 * Where the signed description of the newest release is published (a file in the public repository, written by
 * `npm run release`). The browser reads it directly: nothing about the user is sent to anyone but GitHub.
 */
export const UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/Paul-Kazarin/household_budget/main/releases/latest.json";

/** The file as published: `payload` is a JSON string, signed exactly as written, `signature` is base64. */
export type SignedManifest = { payload: string; signature: string };
export type Release = { version: string; published: string; notes: string[] };
export type UpdateCheck =
  | { status: "current"; installed: string; latest: Release }
  | { status: "available"; installed: string; latest: Release }
  | { status: "error"; installed: string; message: string };

/** "1.10.2" -> [1, 10, 2]; null when it is not three plain numbers. */
const parts = (v: string): number[] | null => {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
};

/** True when version `a` is newer than version `b`. Unreadable versions are never newer. */
export function isNewer(a: string, b: string): boolean {
  const x = parts(a);
  const y = parts(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

const fromBase64 = (b64: string): Uint8Array<ArrayBuffer> => {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** Checks the ECDSA P-256 / SHA-256 signature of the payload text against the public key built into the app. */
export async function verifyManifest(m: SignedManifest, key: JsonWebKey = RELEASE_PUBLIC_KEY): Promise<boolean> {
  try {
    const publicKey = await crypto.subtle.importKey("jwk", key, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      publicKey,
      fromBase64(m.signature),
      new TextEncoder().encode(m.payload)
    );
  } catch {
    return false;
  }
}

/** Reads and validates the release described by a verified payload. Null when it is not shaped like one. */
export function parseRelease(payload: string): Release | null {
  try {
    const p = JSON.parse(payload) as Partial<Release>;
    if (typeof p.version !== "string" || !parts(p.version)) return null;
    const notes = Array.isArray(p.notes) ? p.notes.filter((n): n is string => typeof n === "string") : [];
    return { version: p.version, published: typeof p.published === "string" ? p.published : "", notes };
  } catch {
    return null;
  }
}

/** Fetches the newest release, verifies its signature and compares it with the installed version. */
export async function checkForUpdate(
  installed: string,
  opts: { url?: string; key?: JsonWebKey; fetchImpl?: typeof fetch } = {}
): Promise<UpdateCheck> {
  const fail = (message: string): UpdateCheck => ({ status: "error", installed, message });
  let manifest: SignedManifest;
  try {
    // A plain GET with no extra headers, so the browser needs no CORS preflight (raw.githubusercontent.com refuses
    // one). The query string only keeps GitHub's five-minute cache from showing a stale answer.
    const base = opts.url ?? UPDATE_MANIFEST_URL;
    const res = await (opts.fetchImpl ?? fetch)(`${base}?t=${Date.now()}`);
    if (!res.ok) return fail("Could not reach the update server. Try again later.");
    manifest = (await res.json()) as SignedManifest;
  } catch {
    return fail("Could not reach the update server. Check your internet connection and try again.");
  }
  if (typeof manifest?.payload !== "string" || typeof manifest?.signature !== "string") {
    return fail("The update information is not in the expected format.");
  }
  if (!(await verifyManifest(manifest, opts.key))) {
    return fail("The update information could not be verified, so it was ignored. Please tell the person who set this app up.");
  }
  const latest = parseRelease(manifest.payload);
  if (!latest) return fail("The update information is not in the expected format.");
  return { status: isNewer(latest.version, installed) ? "available" : "current", installed, latest };
}
