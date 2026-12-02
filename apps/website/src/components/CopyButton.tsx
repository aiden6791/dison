import { useLocale } from "../content/i18n.js";
import { useEffect, useRef, useState } from "react";

export function CopyButton({
  value,
  label: accessibleLabel,
}: {
  value: string;
  label?: string;
}) {
  const { t } = useLocale();
  const [label, setLabel] = useState("Copy");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(): Promise<void> {
    clearTimeout(timer.current);

    try {
      await navigator.clipboard.writeText(value);
      setLabel("Copied");
    } catch {
      setLabel("Copy failed");
    }

    timer.current = setTimeout(() => setLabel("Copy"), 1500);
  }

  return (
    <button
      className="copy"
      type="button"
      aria-label={accessibleLabel ?? t("Copy code")}
      aria-live="polite"
      onClick={() => void copy()}
    >
      {t(label)}
    </button>
  );
}
