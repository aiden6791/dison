import { useEffect, useRef, useState } from "react";

import { useLocale, languages } from "../content/i18n.js";
import { navigation } from "../content/site.js";
import { Brand } from "./Brand.js";

export function Header() {
  const { t, locale, setLocale } = useLocale();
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
          {open ? t("Close") : t("Menu")}
          <span className="menu-icon" aria-hidden="true">
            <i />
            <i />
          </span>
        </button>
        <nav
          id="primary-nav"
          className={open ? "nav open" : "nav"}
          aria-label={locale === "en" ? "Primary" : t("Documentation")}
        >
          {navigation.map(({ label, href }) => (
            <a key={label} href={href} onClick={() => setOpen(false)}>
              {t(label)}
              {label === "GitHub" ? " ↗" : ""}
            </a>
          ))}
        </nav>
        <select
          className="language-select"
          aria-label={t("Language")}
          value={locale}
          onChange={(event) => {
            const next = languages.find((language) => language === event.target.value);
            if (next) {
              setLocale(next);
            }
          }}
        >
          <option value="en">EN</option>
          <option value="ja">日本語</option>
          <option value="ko">한국어</option>
          <option value="ru">Русский</option>
          <option value="es">Español</option>
        </select>
      </div>
    </header>
  );
}
