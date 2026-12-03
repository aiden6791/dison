import { useState } from "react";
import { useLocale } from "@/content/i18n";
import { documents, documentGroups, documentHref, documentTitle } from "@/content/documents";
import { MarkdownDocument } from "@/components/MarkdownDocument";

export function Documentation({ section }: { section: string }) {
  const { t } = useLocale();
  const [query, setQuery] = useState("");
  const requested = section.split("~")[0] || "README.md";
  const exists = Object.hasOwn(documents, requested);
  const path = exists ? requested : "README.md";
  const body = documents[path] ?? "";
  const q = query.trim().toLowerCase();
  return (
    <main className="wrap api-page" id="main" tabIndex={-1}>
      <header className="api-heading">
        <p className="api-kicker">DISON</p>
        <h1>{t("common.docs")}</h1>
        <p>{t("docs.lead")}</p>
      </header>
      <div className="api-layout">
        <aside className="api-sidebar">
          <label htmlFor="docs-search">{t("docs.search")}</label>
          <input id="docs-search" type="search" value={query} onChange={event => setQuery(event.target.value)} />
          <nav aria-label={t("common.docs")}>
            {documentGroups.map(group => {
              const paths = group.paths.filter(item => Object.hasOwn(documents, item) && (documentTitle(item) + " " + item).toLowerCase().includes(q));
              return paths.length ? <section key={group.title}><h2>{t(group.title)}</h2>{paths.map(item => <a key={item} href={documentHref(item)} aria-current={item === path ? "page" : undefined}>{documentTitle(item)}</a>)}</section> : null;
            })}
          </nav>
        </aside>
        <article className="api-detail" key={path}>
          {!exists && <p className="api-note">{t("docs.missing")}</p>}
          <h2>{documentTitle(path)}</h2>
          <p className="small-note">{t("docs.english")}</p>
          {path === "LICENSE" ? <pre className="license-text" tabIndex={0}>{body}</pre> : <MarkdownDocument body={body} path={path} />}
        </article>
      </div>
    </main>
  );
}
