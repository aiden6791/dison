import { useEffect, useRef, useState } from "react";

export function CopyButton({
  value,
  label: accessibleLabel = "Copy code",
}: {
  value: string;
  label?: string;
}) {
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
      aria-label={accessibleLabel}
      aria-live="polite"
      onClick={() => void copy()}
    >
      {label}
    </button>
  );
}
