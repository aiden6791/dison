import { useLocale } from "@/content/i18n";
import { useEffect, useRef, useState } from "react";

export function CopyButton({ value, label: accessibleLabel }: { value: string; label?: string }) {
  const { t } = useLocale();
  const [label, setLabel] = useState("common.copy");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(): Promise<void> {
    clearTimeout(timer.current);

    try {
      await navigator.clipboard.writeText(value);
      setLabel("common.copied");
    } catch {
      setLabel("common.copyFailed");
    }

    timer.current = setTimeout(() => setLabel("common.copy"), 1500);
  }

  return (
    <button
      className="copy"
      type="button"
      aria-label={accessibleLabel ?? t("common.copyCode")}
      aria-live="polite"
      onClick={() => void copy()}
    >
      {t(label)}
    </button>
  );
}
