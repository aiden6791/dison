import { useLocale } from "@/content/i18n";
import { Architecture } from "@/components/Architecture";
import { CodeExample } from "@/components/CodeExample";
import { Installation } from "@/components/Installation";
import { documentation, modules, repository, source } from "@/content/site";

export function Home() {
  const { t } = useLocale();
  return (
    <main className="wrap" id="main">
      <div className="start">
        <div className="hero-intro">
          <h1>{t("home.title")}</h1>
          <p className="lead">
            {t(
              "home.lead",
            )}
          </p>
          <div className="buttons">
            <a className="btn primary" href="#install">
              {t("home.start")} <span aria-hidden="true">→</span>
            </a>
            <a className="btn secondary" href="#docs">
              {t("common.docs")} <span aria-hidden="true">↗</span>
            </a>
          </div>
          <p className="micro">TypeScript · Node.js 22 · Apache-2.0</p>
        </div>
        <Installation />
        <CodeExample />
      </div>
      <section className="sdk-section" id="sdk" aria-labelledby="sdk-title">
        <div className="section-heading">
          <div>
            <h2 id="sdk-title">{t("home.sdkTitle")}</h2>
            <p>{t("home.sdkLead")}</p>
          </div>
          <a className="text-link" href="#api">
            {t("nav.api")} ↗
          </a>
        </div>
        <div className="features">
          {modules.map((item) => (
            <article className="feature" key={item.title}>
              <h3>{t(item.title)}</h3>
              <p>{t(item.description)}</p>
              <code>{item.api}</code>
            </article>
          ))}
        </div>
      </section>
      <Architecture />
      <section id="docs" aria-labelledby="docs-title">
        <div className="section-heading">
          <div>
            <h2 id="docs-title">{t("common.docs")}</h2>
            <p>{t("docs.lead")}</p>
          </div>
          <a className="text-link" href={`${repository}#readme`}>
            {t("docs.readme")} ↗
          </a>
        </div>
        <p className="small-note">{t("docs.english")}</p>
        <div className="docslinks">
          {documentation.map(({ label, detail, href }) => (
            <a key={label} href={href}>
              <div>
                <strong>{t(label)}</strong>
                <p>{t(detail)}</p>
              </div>
              <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      </section>
      <section className="release" id="releases">
        <div>
          <h3>{t("release.title")}</h3>
          <p>
            {t(
              "release.note",
            )}
          </p>
        </div>
        <div className="release-links">
          <a className="text-link" href={`${repository}/releases`}>
            {t("release.github")} ↗
          </a>
          <a className="text-link" href={`${source}/docs/ROADMAP.md`}>
            {t("release.roadmap")} ↗
          </a>
        </div>
      </section>
    </main>
  );
}
