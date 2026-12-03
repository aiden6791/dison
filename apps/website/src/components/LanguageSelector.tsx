import { useEffect, useRef, useState } from "react";
import { useLocale } from "@/content/i18n";
import type { Locale } from "@/content/i18n";

const choices: { id: Locale; name: string; code: string }[] = [
  { id: "en", name: "English", code: "EN" },
  { id: "ja", name: "日本語", code: "JP" },
  { id: "ko", name: "한국어", code: "KR" },
  { id: "ru", name: "Русский", code: "RU" },
  { id: "es", name: "Español", code: "ES" },
];

export function LanguageSelector() {
  const { locale, setLocale, t } = useLocale();
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = choices.find((item) => item.id === locale) ?? choices[0]!;
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !container.current?.contains(event.target))
        setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  return (
    <div
      className="locale-picker"
      ref={container}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        className="locale-trigger"
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label={t("common.language") + ": " + current.name}
        onClick={() => setOpen((value) => !value)}
      >
        <span lang={current.id}>{current.name}</span>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      </button>
      {open && (
        <ul className="locale-options">
          {choices.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-current={locale === item.id ? "true" : undefined}
                onClick={() => {
                  setLocale(item.id);
                  setOpen(false);
                  button.current?.focus();
                }}
              >
                <span lang={item.id}>{item.name}</span>
                <small>{item.code}</small>
                <span aria-hidden="true">{locale === item.id ? "✓" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
