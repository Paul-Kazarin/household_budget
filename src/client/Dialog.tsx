import { useEffect, useRef, type ReactNode } from "react";

export function Dialog({
  open,
  onClose,
  title,
  width = 480,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  width?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      // The browser also fires "close" when we close the dialog from code (open=false).
      // Only treat it as a user cancel (Esc) while the parent still wants it open.
      // React also bubbles a nested dialog's close event up to this one, so ignore events from other dialogs.
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        if (openRef.current) onClose();
      }}
      style={{ width, maxWidth: "95vw", border: "1px solid var(--line)", borderRadius: 8, padding: 16 }}
    >
      <h2 style={{ marginTop: 0 }}>{title}</h2>
      {open && children}
    </dialog>
  );
}
