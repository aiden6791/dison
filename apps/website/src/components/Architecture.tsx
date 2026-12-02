import { useLocale } from "@/content/i18n";
import { source } from "@/content/site";

export function Architecture() {
  const { t } = useLocale();
  return (
    <section className="arch" id="architecture">
      <div>
        <h2>{t("architecture.title")}</h2>
        <p>
          {t(
            "architecture.note",
          )}
        </p>
        <a className="text-link" href={`${source}/docs/ARCHITECTURE.md`}>
          {t("architecture.read")} ↗
        </a>
      </div>
      <div className="diagram" aria-label={t("architecture.diagram")}>
        <div className="node wide">Discord Gateway / REST</div>
        <div className="connector" aria-hidden="true">
          │
        </div>
        <div className="node core wide">DISON Core · discord.js</div>
        <div className="connector">{t("architecture.ipc")}</div>
        {["A", "B", "C"].map((worker) => (
          <div key={worker} className="node worker">
            Worker {worker}
            <br />
            SDK · Plugin
          </div>
        ))}
      </div>
    </section>
  );
}
