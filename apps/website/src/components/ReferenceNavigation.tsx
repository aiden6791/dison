import { useState } from "react";
import type { ReactNode } from "react";

export function ReferenceNavigation({ label, id, children, kind = "index" }: { label: string; id: string; children: ReactNode; kind?: "index" | "toc" }) {
  const [open, setOpen] = useState(false);
  return (
    <aside className={kind === "index" ? "reference-index" : "reference-toc"}>
      <button className="reference-toggle" type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <span>{label}</span><span aria-hidden="true">{open ? "−" : "+"}</span>
      </button>
      <div className="reference-nav-content" id={id} data-open={open} onClick={event => { if (event.target instanceof Element && event.target.closest("a")) setOpen(false); }}>
        {children}
      </div>
    </aside>
  );
}
