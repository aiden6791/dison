import { useState } from "react";

import { CopyButton } from "@/components/CopyButton";
import { apiEntries } from "@/content/api";
import { useLocale } from "@/content/i18n";
import { source } from "@/content/site";

export function ApiReference({ section }: { section: string }) {
  const { t, apiText } = useLocale();
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const selected = apiEntries.find((entry) => entry.id === section) ?? apiEntries[0]!;
  const copy = apiText(selected.id);
  const filtered = apiEntries.filter((entry) =>
    [
      entry.title,
      t(entry.group),
      apiText(entry.id).description,
      ...entry.methods.flatMap((method) => [
        method.signature,
        apiText(entry.id).methods[method.id],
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
        <h1>{t("nav.api")}</h1>
        <p>
          {t(
            "api.lead",
          )}
        </p>
      </div>
      <div className="api-layout">
        <aside className="api-sidebar">
          <label htmlFor="api-search">{t("api.search")}</label>
          <input
            id="api-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="PluginBase, reply, Task…"
          />
          <nav aria-label={t("api.index")}>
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
            {filtered.length === 0 && <p>{t("api.empty")}</p>}
          </nav>
        </aside>
        <article className="api-detail" key={selected.id}>
          <div className="api-detail-top">
            <div>
              <p className="api-kicker">{t(selected.group)}</p>
              <h2>{selected.title}</h2>
            </div>
            <div className="api-sources">
              {selected.sources.map((file) => (
                <a key={file} className="text-link" href={`${source}/${file}`}>
                  {t("api.source")}: {file.split("/").pop()} ↗
                </a>
              ))}
            </div>
          </div>
          <p className="api-description">{copy.description}</p>
          <p className="api-note">
            {t(
              "api.note",
            )}
          </p>
          <h3>{t("api.methods")}</h3>
          {selected.methods.map((method) => (
            <section className="api-method" key={method.id}>
              <pre tabIndex={0}>
                <code>{method.signature}</code>
              </pre>
              <p>{copy.methods[method.id]}</p>
            </section>
          ))}
          <h3>{t("api.scope")}</h3>
          <p>{copy.requirements}</p>
          <h3>{t("api.usage")}</h3>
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
