import { useState } from "react";
import { Dialog } from "./Dialog";
import { checkForUpdate, type UpdateCheck as Result } from "./updates";
import { t } from "./i18n";

type Status = { version: string; canUpdate: boolean; enabled: boolean };
type Install = { state: "idle" } | { state: "working" } | { state: "done"; to: string } | { state: "failed"; message: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Page footer: the installed version, "Check for updates" and, when this copy allows it, "Update". Nothing is contacted until a click. */
export function UpdateCheck() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [install, setInstall] = useState<Install>({ state: "idle" });
  const check = async () => {
    setOpen(true);
    setBusy(true);
    setResult(null);
    setInstall({ state: "idle" });
    const [r, s] = await Promise.all([
      checkForUpdate(__APP_VERSION__),
      fetch("/api/update/status").then((x) => (x.ok ? (x.json() as Promise<Status>) : null)).catch(() => null),
    ]);
    setStatus(s);
    setResult(r);
    setBusy(false);
  };
  const update = async () => {
    setInstall({ state: "working" });
    try {
      const res = await fetch("/api/update", { method: "POST", headers: { "X-Update-Confirm": "1" } });
      const body = (await res.json().catch(() => null)) as { error?: string; to?: string } | null;
      if (!res.ok || !body?.to) return setInstall({ state: "failed", message: t(body?.error ?? "The update failed. Nothing else was changed.") });
      setInstall({ state: "done", to: body.to });
      // The new code takes a few seconds to reach every server: wait until it answers with the new version, then reload.
      for (let i = 0; i < 20; i++) {
        await sleep(2000);
        const s = await fetch("/api/update/status", { cache: "no-store" }).then((x) => (x.ok ? (x.json() as Promise<Status>) : null)).catch(() => null);
        if (s?.version === body.to) break;
      }
      window.location.reload();
    } catch {
      setInstall({ state: "failed", message: t("Lost the connection during the update. Reload the page and check the version shown at the bottom.") });
    }
  };
  const working = install.state === "working" || install.state === "done";
  return (
    <footer style={{ fontSize: 13, color: "var(--muted)", display: "flex", gap: 12, alignItems: "center", padding: "4px 0 16px" }}>
      <span>{t("Version {v}", { v: __APP_VERSION__ })}</span>
      <button onClick={check}>{t("Check for updates")}</button>
      <Dialog open={open} onClose={() => !working && setOpen(false)} title={t("Check for updates")} width={520}>
        {busy || result === null ? (
          <p>{t("Checking…")}</p>
        ) : result.status === "error" ? (
          <p role="alert" style={{ color: "var(--err)" }}>{result.message}</p>
        ) : result.status === "current" ? (
          <p>{t("You have the newest version ({v}).", { v: result.installed })}</p>
        ) : (
          <>
            <p>
              <strong>{t("Version {v} is available", { v: result.latest.version })}</strong>
              {result.latest.published ? ` (${result.latest.published})` : ""}. {t("You have {v}.", { v: result.installed })}
            </p>
            {result.latest.notes.length > 0 && (
              <>
                <p style={{ marginBottom: 4 }}>{t("What is new:")}</p>
                <ul style={{ marginTop: 0 }}>
                  {result.latest.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </>
            )}
            {install.state === "idle" && status?.canUpdate && (
              <>
                <p>
                  {t("Updating takes about a minute. Your data stays as it is; if this version needs changes to the database, they are made first, and the page then reloads by itself.")}
                </p>
                <button onClick={update}>{t("Update to {v}", { v: result.latest.version })}</button>
              </>
            )}
            {install.state === "idle" && !status?.canUpdate && (
              <p>
                {status?.enabled
                  ? t("Only the person who set this app up can install the update from here.")
                  : t("To update, ask the person who set this app up for you.")}
              </p>
            )}
            {install.state === "working" && <p role="status">{t("Installing… please keep this page open.")}</p>}
            {install.state === "done" && <p role="status">{t("Version {v} is installed. Reloading…", { v: install.to })}</p>}
            {install.state === "failed" && <p role="alert" style={{ color: "var(--err)" }}>{install.message}</p>}
          </>
        )}
        <div style={{ textAlign: "right" }}>
          <button disabled={working} onClick={() => setOpen(false)}>{t("Close")}</button>
        </div>
      </Dialog>
    </footer>
  );
}
