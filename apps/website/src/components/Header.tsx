import { useEffect, useRef, useState } from "react";

import { navigation } from "../content/site.js";
import { Brand } from "./Brand.js";

export function Header() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        button.current?.focus();
      }
    };
    const media = window.matchMedia("(max-width: 700px)");
    const closeOnResize = (): void => {
      if (!media.matches) {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", closeOnEscape);
    media.addEventListener("change", closeOnResize);

    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      media.removeEventListener("change", closeOnResize);
    };
  }, [open]);

  return (
    <header className="header" id="top">
      <div className="wrap header-inner">
        <Brand />
        <button
          ref={button}
          type="button"
          className="menu-toggle"
          aria-controls="primary-nav"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Menu"}
          <span className="menu-icon" aria-hidden="true">
            <i />
            <i />
          </span>
        </button>
        <nav id="primary-nav" className={open ? "nav open" : "nav"} aria-label="Primary">
          {navigation.map(({ label, href }) => (
            <a key={label} href={href} onClick={() => setOpen(false)}>
              {label}
              {label === "GitHub" ? " ↗" : ""}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}
