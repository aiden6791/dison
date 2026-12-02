import { useState } from "react";

import { CopyButton } from "../components/CopyButton.js";
import { apiEntries } from "../content/api.js";
import { localize, useLocale } from "../content/i18n.js";
import { source } from "../content/site.js";

export function ApiReference({ section }: { section: string }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const selected = apiEntries.find((entry) => entry.id === section) ?? apiEntries[0]!;
  const filtered = apiEntries.filter((entry) =>
    [
      entry.title,
      t(entry.group),
      localize(entry.description, locale),
      ...entry.methods.flatMap((method) => [
        method.signature,
        localize(method.description, locale),
      ]),
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(q),
  );
  const groups = [...new Set(filtered.map((entry) => entry.group))];

  return (
    <main className="wrap api-page" id="main" tabIndex={-1}>
      <div className="api-heading">
        <p className="api-kicker">@dison/sdk</p>
        <h1>{t("API reference")}</h1>
        <p>
          {t(
            "Public API of the current SDK. Signatures use TypeScript; identifiers and examples are shared across languages.",
          )}
        </p>
      </div>
      <div className="api-layout">
        <aside className="api-sidebar">
          <label htmlFor="api-search">{t("Search classes and methods")}</label>
          <input
            id="api-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="PluginBase, reply, Task…"
          />
          <nav aria-label={t("API index")}>
            {groups.map((group) => (
              <section key={group}>
                <h2>{t(group)}</h2>
                {filtered
                  .filter((entry) => entry.group === group)
                  .map((entry) => (
                    <a
                      key={entry.id}
                      href={`#api/${entry.id}`}
                      aria-current={entry.id === selected.id ? "page" : undefined}
                    >
                      {entry.title}
                    </a>
                  ))}
              </section>
            ))}
            {filtered.length === 0 && <p>{t("No matching API.")}</p>}
          </nav>
        </aside>
        <article className="api-detail" key={selected.id}>
          <div className="api-detail-top">
            <div>
              <p className="api-kicker">{t(selected.group)}</p>
              <h2>{selected.title}</h2>
            </div>
            <a className="text-link" href={`${source}/packages/sdk/src/${selected.file}`}>
              {t("Source")} ↗
            </a>
          </div>
          <p className="api-description">{localize(selected.description, locale)}</p>
          <p className="api-note">
            {t(
              "Pre-alpha API. Live Discord verification is pending. Internal worker methods are excluded.",
            )}
          </p>
          <h3>{t("Methods and signatures")}</h3>
          {selected.methods.map((method) => (
            <section className="api-method" key={method.signature}>
              <pre tabIndex={0}>
                <code>{method.signature}</code>
              </pre>
              <p>{localize(method.description, locale)}</p>
            </section>
          ))}
          <h3>{t("Scope and requirements")}</h3>
          <p>{localize(selected.requirements, locale)}</p>
          <h3>{t("Usage")}</h3>
          <div className="codebox">
            <div className="code-top">
              <span>TypeScript</span>
              <CopyButton key={selected.id} value={selected.example} />
            </div>
            <pre tabIndex={0}>
              <code>{selected.example}</code>
            </pre>
          </div>
        </article>
      </div>
    </main>
  );
}
