import type { ReactNode } from "react";
import { SideDrawer, useMediaQuery } from "@/components/SideDrawer";

export function ReferenceNavigation({
  label,
  id,
  children,
  kind = "index",
}: {
  label: string;
  id: string;
  children: ReactNode;
  kind?: "index" | "toc";
}) {
  const compact = useMediaQuery(kind === "index" ? "(max-width: 720px)" : "(max-width: 1000px)");
  return (
    <aside className={kind === "index" ? "reference-index" : "reference-toc"}>
      {compact ? (
        <SideDrawer
          id={id}
          label={label}
          triggerClass="reference-toggle"
          side={kind === "index" ? "left" : "right"}
          icon={kind}
        >
          {children}
        </SideDrawer>
      ) : (
        <div className="reference-nav-content" id={id}>
          {children}
        </div>
      )}
    </aside>
  );
}
