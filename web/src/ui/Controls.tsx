import { useEffect, useId, useRef, useState, type ReactNode } from "react";

const paths = {
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4M17 3v4M3 10h18M8 14h2m4 0h2m-8 3h2",
  list: "M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  moon: "M21 13A9 9 0 1 1 11 3a8 8 0 0 0 10 10Z",
  gear: "M10 2h4l.7 2.5 2 .9 2.3-1 2 3.5-2 1.8v4.6l2 1.8-2 3.5-2.3-1-2 .9L14 22h-4l-.7-2.5-2-.9-2.3 1-2-3.5 2-1.8V9.7L3 7.9l2-3.5 2.3 1 2-.9ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  more: "M5 12h.2M12 12h.2M19 12h.2",
};

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === "more" ? 3.5 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function ActionMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  return <div ref={root} className="action-menu" onKeyDown={e => {
    if (e.key === "Escape" && open) { e.stopPropagation(); close(); }
  }}>
    <button ref={trigger} title={label} aria-label={label} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}><Icon name="more" /></button>
    <div id={id} className="action-panel" hidden={!open} onClick={e => {
      if ((e.target as Element).closest("button")) close();
    }}>{children}</div>
  </div>;
}
