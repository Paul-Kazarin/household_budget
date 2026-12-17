import { RELEASE_PUBLIC_KEY } from "./releaseKey";
import { t } from "./i18n";

/**
 * Where the signed description of the newest release is published (a file in the public repository, written by
 * `npm run release`). The browser reads it directly: nothing about the user is sent to anyone but GitHub.
 */
export const UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/Paul-Kazarin/household_budget/main/releases/latest.json";

/** The file as published: `payload` is a JSON string, signed exactly as written, `signature` is base64. */
export type SignedManifest = { payload: string; signature: string };
export type Release = { version: string; published: string; notes: string[] };
/** One file of a release bundle: `path` is relative to the release's folder, `sha256` is lowercase hex. */
export type BundleFile = { path: string; sha256: string; size: number };
/** What the signed payload says about the installable bundle (absent in releases that only announce). */
export type Bundle = { version: string; base: string; files: BundleFile[]; mainModule: string; compatibilityDate: string };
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

const SAFE_PATH = /^(?!.*\.\.)[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*$/;
/** The bundle a verified payload describes, or null when it has none or it is malformed (never trust a half-valid one). */
export function parseBundle(payload: string): Bundle | null {
  try {
    const p = JSON.parse(payload) as Record<string, unknown>;
    if (typeof p.version !== "string" || !parts(p.version)) return null;
    if (typeof p.base !== "string" || !/^https:\/\/raw\.githubusercontent\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/[0-9.]+$/.test(p.base)) return null;
    if (typeof p.mainModule !== "string" || !SAFE_PATH.test(p.mainModule)) return null;
    if (typeof p.compatibilityDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(p.compatibilityDate)) return null;
    if (!Array.isArray(p.files) || p.files.length === 0) return null;
    const files: BundleFile[] = [];
    for (const f of p.files as Record<string, unknown>[]) {
      if (typeof f?.path !== "string" || !SAFE_PATH.test(f.path)) return null;
      if (typeof f.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(f.sha256)) return null;
      if (!Number.isInteger(f.size) || (f.size as number) < 0) return null;
      files.push({ path: f.path, sha256: f.sha256, size: f.size as number });
    }
    if (new Set(files.map((f) => f.path)).size !== files.length) return null;
    if (!files.some((f) => f.path === p.mainModule)) return null;
    return { version: p.version, base: p.base, files, mainModule: p.mainModule, compatibilityDate: p.compatibilityDate };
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
    if (!res.ok) return fail(t("Could not reach the update server. Try again later."));
    manifest = (await res.json()) as SignedManifest;
  } catch {
    return fail(t("Could not reach the update server. Check your internet connection and try again."));
  }
  if (typeof manifest?.payload !== "string" || typeof manifest?.signature !== "string") {
    return fail(t("The update information is not in the expected format."));
  }
  if (!(await verifyManifest(manifest, opts.key))) {
    return fail(t("The update information could not be verified, so it was ignored. Please tell the person who set this app up."));
  }
  const latest = parseRelease(manifest.payload);
  if (!latest) return fail(t("The update information is not in the expected format."));
  return { status: isNewer(latest.version, installed) ? "available" : "current", installed, latest };
}
