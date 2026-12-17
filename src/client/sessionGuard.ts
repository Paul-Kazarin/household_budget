import { t } from "./i18n";
/**
 * Cloudflare Access ends the login session after a while. From then on every /api request either gets a
 * redirect to the Access login page (which the browser refuses to follow for a fetch, so fetch throws a
 * TypeError) or a 401/403. Without a message the page just seems to ignore clicks such as "Save".
 * This wraps fetch once and shows a banner when an /api request looks like it hit the expired session.
 */
export const SESSION_MESSAGE = t("Session timed out. Please relogin.");

/** True when a response or failure of an /api request means the login session is gone. */
export function sessionExpired(outcome: { status: number } | { error: unknown } | { redirectedAway: true }, online: boolean): boolean {
  if ("status" in outcome) return outcome.status === 401 || outcome.status === 403;
  if ("redirectedAway" in outcome) return true;
  // A TypeError is how fetch reports the blocked redirect to the login page; offline is a different problem.
  return online && outcome.error instanceof TypeError;
}

function showBanner() {
  if (document.getElementById("session-expired")) return;
  const bar = document.createElement("div");
  bar.id = "session-expired";
  bar.setAttribute("role", "alert");
  bar.style.cssText =
    "position:fixed;top:0;left:0;right:0;z-index:100000;background:#b00020;color:#fff;padding:12px 16px;" +
    "font:600 15px system-ui,sans-serif;display:flex;gap:16px;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.3)";
  const text = document.createElement("span");
  text.textContent = SESSION_MESSAGE;
  const button = document.createElement("button");
  button.textContent = t("Log in again");
  button.onclick = () => window.location.reload();
  bar.appendChild(text);
  bar.appendChild(button);
  document.body.appendChild(bar);
}

const isApi = (input: RequestInfo | URL): boolean => {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const url = new URL(raw, window.location.href);
  return url.origin === window.location.origin && url.pathname.startsWith("/api/");
};

export function installSessionGuard() {
  const original = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const api = isApi(input);
    try {
      const res = await original(input, init);
      if (api && (sessionExpired({ status: res.status }, navigator.onLine) || (res.redirected && new URL(res.url).origin !== window.location.origin))) showBanner();
      return res;
    } catch (error) {
      if (api && sessionExpired({ error }, navigator.onLine)) showBanner();
      throw error;
    }
  };
}
