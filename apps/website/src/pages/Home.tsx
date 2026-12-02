import { useLocale } from "../content/i18n.js";
import { Architecture } from "../components/Architecture.js";
import { CodeExample } from "../components/CodeExample.js";
import { Installation } from "../components/Installation.js";
import { documentation, repository, source } from "../content/site.js";

const modules = [
  {
    title: "Plugin lifecycle",
    description: "Load, enable and disable independent plugins with dependency ordering.",
    api: "PluginBase · Listener",
  },
  {
    title: "Discord integration",
    description: "Use native discord.js builders and scoped remote operations.",
    api: "Dison.getDiscord()",
  },
  {
    title: "Commands and events",
    description: "Typed listeners, prefix and slash commands, buttons, selects and modals.",
    api: "Command · Event · InteractionHandler",
  },
  {
    title: "Plugin utilities",
    description: "Persistent configuration and data, scheduled tasks, services and logging.",
    api: "Config · PluginData · TaskScheduler",
  },
  {
    title: "Plugin formats",
    description: "Develop with single files or directories, then distribute .dison archives.",
    api: "Script · Directory · Archive",
  },
  {
    title: "Runtime management",
    description: "Revalidate and reload workers, recover from crashes and inspect runtime state.",
    api: "CLI · Reload · Recovery",
  },
] as const;

export function Home() {
  const { t } = useLocale();
  return (
    <main className="wrap" id="main">
      <div className="start">
        <div className="hero-intro">
          <h1>{t("One bot. Independent plugins.")}</h1>
          <p className="lead">
            {t(
              "An object-oriented Discord plugin framework built on discord.js. Write TypeScript or JavaScript plugins without managing another bot connection.",
            )}
          </p>
          <div className="buttons">
            <a className="btn primary" href="#install">
              {t("Get started")} <span aria-hidden="true">→</span>
            </a>
            <a className="btn secondary" href="#docs">
              {t("Documentation")} <span aria-hidden="true">↗</span>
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
            <h2 id="sdk-title">{t("The plugin SDK")}</h2>
            <p>{t("Focus on plugin logic. DISON manages the runtime.")}</p>
          </div>
          <a className="text-link" href="#api">
            {t("API reference")} ↗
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
            <h2 id="docs-title">{t("Documentation")}</h2>
            <p>{t("Build, run and distribute your plugins.")}</p>
          </div>
          <a className="text-link" href={`${repository}#readme`}>
            {t("Read README")} ↗
          </a>
        </div>
        <p className="small-note">{t("External guides are currently in English.")}</p>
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
          <h3>{t("Releases")}</h3>
          <p>
            {t(
              "Source builds are available. Public npm packages and a stable release have not been published. Live Discord QA remains pending.",
            )}
          </p>
        </div>
        <div className="release-links">
          <a className="text-link" href={`${repository}/releases`}>
            {t("GitHub releases")} ↗
          </a>
          <a className="text-link" href={`${source}/docs/ROADMAP.md`}>
            {t("Roadmap")} ↗
          </a>
        </div>
      </section>
    </main>
  );
}
