import { useState } from "react";
import { CopyButton } from "@/components/CopyButton";
import { ReferenceNavigation } from "@/components/ReferenceNavigation";
import { apiEntries } from "@/content/api";
import { useLocale } from "@/content/i18n";
import { source } from "@/content/site";

export function ApiReference({ section }: { section: string }) {
  const { t, apiText } = useLocale();
  const [query, setQuery] = useState("");
  const q = query.trim().toLocaleLowerCase();
  const entryId = section.split("~")[0];
  const selected = apiEntries.find((entry) => entry.id === entryId) ?? apiEntries[0]!;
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
  const href = (id: string) => "#api/" + selected.id + "~" + encodeURIComponent(id);
  const related = apiEntries.filter(
    (entry) => entry.id !== selected.id && entry.group === selected.group,
  );
  return (
    <main className="wrap api-page" id="main" tabIndex={-1}>
      <header className="api-heading">
        <div className="reference-breadcrumb">
          <a href="#docs">{t("common.docs")}</a>
          <span>/</span>
          <a href="#api">{t("nav.api")}</a>
        </div>
        <p className="api-kicker">@dison/sdk</p>
        <h1>{t("nav.api")}</h1>
        <p>{t("api.lead")}</p>
      </header>
      <div className="reference-layout">
        <ReferenceNavigation label={t("api.index")} id="api-navigation">
          <div className="api-sidebar reference-sidebar">
            <div className="reference-switch">
              <a href="#docs">{t("common.docs")}</a>
              <a href="#api" aria-current="page">
                {t("nav.api")}
              </a>
            </div>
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
                        href={"#api/" + entry.id}
                        aria-current={entry.id === selected.id ? "page" : undefined}
                      >
                        {entry.title}
                      </a>
                    ))}
                </section>
              ))}
              {!filtered.length && <p>{t("api.empty")}</p>}
            </nav>
          </div>
        </ReferenceNavigation>
        <article className="api-detail reference-body" key={selected.id}>
          <p className="api-kicker">{t(selected.group)}</p>
          <h2 className="reference-title">{selected.title}</h2>
          <p className="api-description">{copy.description}</p>
          <p className="api-note">{t("api.note")}</p>
          <section id="scope" className="reference-section">
            <h3>{t("api.scope")}</h3>
            <p>{copy.requirements}</p>
          </section>
          <section id="methods" className="reference-section">
            <h3>{t("api.methods")}</h3>
            {selected.methods.map((method) => (
              <section className="api-method-group" id={"group-" + method.id} key={method.id}>
                <h4>{method.id}</h4>
                <p>{copy.methods[method.id]}</p>
                {method.symbols.map((symbol) => (
                  <section
                    className="api-symbol"
                    key={symbol.symbol}
                    id={"symbol-" + symbol.symbol}
                  >
                    <div className="symbol-heading">
                      <h5>
                        <a href={href("symbol-" + symbol.symbol)}>{symbol.symbol}</a>
                      </h5>
                      <span>{t("api.kind." + symbol.kind)}</span>
                    </div>
                    {symbol.description && (
                      <p className="source-description" lang="en">
                        {symbol.description}
                      </p>
                    )}
                    <div className="signature">
                      <pre tabIndex={0}>
                        <code>{symbol.signature}</code>
                      </pre>
                      <CopyButton value={symbol.signature} />
                    </div>
                    {symbol.kind !== "declaration" && (
                      <>
                        <h6>{t("api.parameters")}</h6>
                        {symbol.parameters.length ? (
                          <div className="doc-table">
                            <table>
                              <thead>
                                <tr>
                                  <th>{t("api.parameter")}</th>
                                  <th>{t("api.type")}</th>
                                  <th>{t("api.required")}</th>
                                  <th>{t("api.default")}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {symbol.parameters.map((parameter) => (
                                  <tr key={parameter.name}>
                                    <td>
                                      <code>
                                        {parameter.rest ? "..." : ""}
                                        {parameter.name}
                                      </code>
                                      {parameter.description && (
                                        <div className="small-note" lang="en">
                                          {parameter.description}
                                        </div>
                                      )}
                                    </td>
                                    <td>
                                      <code>{parameter.type ?? t("api.unspecified")}</code>
                                    </td>
                                    <td>
                                      {t(
                                        parameter.optional || parameter.rest ? "api.no" : "api.yes",
                                      )}
                                    </td>
                                    <td>
                                      <code>{parameter.defaultValue ?? "—"}</code>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="small-note">{t("api.none")}</p>
                        )}
                        <h6>{t("api.returns")}</h6>
                        <p>
                          <code>{symbol.returnType ?? t("api.unspecified")}</code>
                        </p>
                        {symbol.returnDescription && <p lang="en">{symbol.returnDescription}</p>}
                        <h6>{t("api.exceptions")}</h6>
                        {symbol.throws.length ? (
                          <ul lang="en">
                            {symbol.throws.map((value, i) => (
                              <li key={i}>{value}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="small-note">{t("api.noThrows")}</p>
                        )}
                        {symbol.explicitThrows.length > 0 && (
                          <>
                            <p className="small-note">{t("api.explicitThrows")}</p>
                            <ul lang="en">
                              {symbol.explicitThrows.map((value) => (
                                <li key={value}>
                                  <code>{value}</code>
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </>
                    )}
                    <div className="symbol-source">
                      {symbol.exampleMatched && <a href={href("usage")}>{t("api.usage")} ↓</a>}
                      {symbol.sources.map((file) => (
                        <a key={file} href={source + "/" + file}>
                          {t("api.source")}: {file.split("/").pop()} ↗
                        </a>
                      ))}
                    </div>
                  </section>
                ))}
              </section>
            ))}
          </section>
          <section className="reference-section" id="usage">
            <h3>{t("api.usage")}</h3>
            <p className="small-note">{t("api.exampleScope")}</p>
            <div className="codebox">
              <div className="code-top">
                <span>TypeScript</span>
                <CopyButton value={selected.example} />
              </div>
              <pre tabIndex={0}>
                <code>{selected.example}</code>
              </pre>
            </div>
          </section>
          <section id="related" className="reference-section">
            <h3>{t("api.related")}</h3>
            <div className="related-links">
              {related.map((entry) => (
                <a key={entry.id} href={"#api/" + entry.id}>
                  {entry.title}
                </a>
              ))}
              <a href="#docs/docs/specification/SDK.md">{t("docs.sdk")}</a>
              <a href="#docs/docs/specification/SECURITY.md">{t("docs.security")}</a>
            </div>
          </section>
        </article>
        <ReferenceNavigation label={t("docs.onPage")} id="api-toc" kind="toc">
          <nav aria-label={t("docs.onPage")} className="reference-toc-links">
            <h2>{t("docs.onPage")}</h2>
            <a href={href("scope")}>{t("api.scope")}</a>
            <a href={href("methods")}>{t("api.methods")}</a>
            {selected.methods.map((method) => (
              <a className="toc-child" key={method.id} href={href("group-" + method.id)}>
                {method.id}
              </a>
            ))}
            <a href={href("usage")}>{t("api.usage")}</a>
            <a href={href("related")}>{t("api.related")}</a>
          </nav>
        </ReferenceNavigation>
      </div>
    </main>
  );
}
