import { useState } from "react";
import { Dialog } from "./Dialog";
import { checkForUpdate, type UpdateCheck as Result } from "./updates";

/** Page footer: the installed version and a "Check for updates" button. Nothing is contacted until it is clicked. */
export function UpdateCheck() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const check = async () => {
    setOpen(true);
    setBusy(true);
    setResult(null);
    setResult(await checkForUpdate(__APP_VERSION__));
    setBusy(false);
  };
  return (
    <footer style={{ fontSize: 13, color: "#555", display: "flex", gap: 12, alignItems: "center", padding: "4px 0 16px" }}>
      <span>Version {__APP_VERSION__}</span>
      <button onClick={check}>Check for updates</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Check for updates" width={520}>
        {busy || result === null ? (
          <p>Checking…</p>
        ) : result.status === "error" ? (
          <p role="alert" style={{ color: "crimson" }}>{result.message}</p>
        ) : result.status === "current" ? (
          <p>You have the newest version ({result.installed}).</p>
        ) : (
          <>
            <p>
              <strong>Version {result.latest.version} is available</strong>
              {result.latest.published ? ` (${result.latest.published})` : ""}. You have {result.installed}.
            </p>
            {result.latest.notes.length > 0 && (
              <>
                <p style={{ marginBottom: 4 }}>What is new:</p>
                <ul style={{ marginTop: 0 }}>
                  {result.latest.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              </>
            )}
            <p>To update, ask the person who set this app up for you.</p>
          </>
        )}
        <div style={{ textAlign: "right" }}>
          <button onClick={() => setOpen(false)}>Close</button>
        </div>
      </Dialog>
    </footer>
  );
}
