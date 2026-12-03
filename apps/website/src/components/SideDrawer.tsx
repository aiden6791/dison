import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { useLocale } from "@/content/i18n";

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    [query],
  );
  const snapshot = useCallback(() => window.matchMedia(query).matches, [query]);
  return useSyncExternalStore(subscribe, snapshot, () => false);
}

export function SideDrawer({
  id,
  label,
  triggerClass,
  side = "right",
  icon = "menu",
  children,
}: {
  id: string;
  label: string;
  triggerClass: string;
  side?: "left" | "right";
  icon?: "menu" | "index" | "toc";
  children: ReactNode;
}) {
  const { t } = useLocale();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreScroll = useRef<(() => void) | null>(null);
  const [open, setOpen] = useState(false);
  const unlock = useCallback(() => {
    restoreScroll.current?.();
    restoreScroll.current = null;
  }, []);
  useEffect(() => unlock, [unlock]);

  function show() {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    panel.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    restoreScroll.current = () => {
      document.body.style.overflow = previous;
    };
    setOpen(true);
  }

  function close() {
    dialog.current?.close();
    unlock();
    setOpen(false);
  }

  return (
    <>
      <button
        ref={trigger}
        className={triggerClass}
        type="button"
        aria-haspopup="dialog"
        aria-controls={id}
        aria-expanded={open}
        onClick={show}
      >
        <span>{label}</span>
        <svg
          className="drawer-trigger-icon"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          {icon === "menu" ? (
            <path d="M3 7h18M3 12h18M3 17h18" />
          ) : icon === "index" ? (
            <path d="M4 4h16v16H4zM10 4v16M6 8h2M6 12h2" />
          ) : (
            <path d="M5 6h14M8 12h11M8 18h11" />
          )}
        </svg>
      </button>
      <dialog
        ref={dialog}
        id={id}
        className={"side-drawer side-drawer-" + side}
        aria-labelledby={id + "-label"}
        onCancel={(event) => {
          event.preventDefault();
          close();
        }}
        onClose={() => {
          unlock();
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
          else if (event.target instanceof Element && event.target.closest("a")) close();
        }}
      >
        <div className="side-drawer-shell">
          <div className="side-drawer-heading">
            <span id={id + "-label"}>{label}</span>
            <button
              type="button"
              className="side-drawer-close"
              aria-label={t("common.close")}
              onClick={close}
              autoFocus
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
              >
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="side-drawer-content">{children}</div>
        </div>
      </dialog>
    </>
  );
}
