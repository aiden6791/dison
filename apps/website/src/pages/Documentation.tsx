import { useState } from "react";
import { useLocale } from "@/content/i18n";
import {
  documents,
  documentGroups,
  documentHref,
  documentTitle,
  markdownHeadings,
} from "@/content/documents";
import { localizedGuides } from "@/content/guides";
import { MarkdownDocument } from "@/components/MarkdownDocument";
import { ReferenceNavigation } from "@/components/ReferenceNavigation";

export function Documentation({ section }: { section: string }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const guides = localizedGuides(locale);
  const all: Record<string, string> = { ...documents, ...guides };
  const requested = section.split("~")[0] || "guides/start.md";
  const exists = Object.hasOwn(all, requested);
  const path = exists ? requested : "guides/start.md";
  const body = all[path] ?? "";
  const localized = Object.hasOwn(guides, path);
  const title = (item: string) => guides[item]?.match(/^#\s+(.+)$/m)?.[1] ?? documentTitle(item);
  const q = query.trim().toLowerCase();
  const headings =
    path === "LICENSE" ? [] : markdownHeadings(body).filter((item) => item.level >= 2);
  return (
    <main className="wrap api-page" id="main" tabIndex={-1}>
      <header className="api-heading">
        <div className="reference-breadcrumb">
          <a href="#top">DISON</a>
          <span>/</span>
          <a href="#docs">{t("common.docs")}</a>
        </div>
        <h1>{t("common.docs")}</h1>
        <p>{t("docs.lead")}</p>
      </header>
      <div className="reference-layout">
        <ReferenceNavigation label={t("common.docs")} id="docs-navigation">
          <div className="api-sidebar reference-sidebar">
            <div className="reference-switch">
              <a href="#docs" aria-current="page">
                {t("common.docs")}
              </a>
              <a href="#api">{t("nav.api")}</a>
            </div>
            <label htmlFor="docs-search">{t("docs.search")}</label>
            <input
              id="docs-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <nav aria-label={t("common.docs")}>
              {documentGroups.map((group) => {
                const paths = group.paths.filter(
                  (item) =>
                    Object.hasOwn(all, item) &&
                    (title(item) + " " + item + " " + all[item]).toLowerCase().includes(q),
                );
                return paths.length ? (
                  <section key={group.title}>
                    <h2>{t(group.title)}</h2>
                    {paths.map((item) => (
                      <a
                        key={item}
                        href={documentHref(item)}
                        aria-current={item === path ? "page" : undefined}
                      >
                        {title(item)}
                      </a>
                    ))}
                  </section>
                ) : null;
              })}
              {!Object.keys(all).some((item) =>
                (title(item) + " " + item + " " + all[item]).toLowerCase().includes(q),
              ) && <p>{t("api.empty")}</p>}
            </nav>
          </div>
        </ReferenceNavigation>
        <article className="api-detail reference-body" key={path}>
          {!exists && <p className="api-note">{t("docs.missing")}</p>}
          <h2 className="reference-title">{title(path)}</h2>
          {!localized && locale !== "en" && <p className="small-note">{t("docs.english")}</p>}
          {path === "LICENSE" ? (
            <pre className="license-text" tabIndex={0}>
              {body}
            </pre>
          ) : (
            <MarkdownDocument
              body={body.replace(/^#\s+.+\r?\n/, "")}
              path={path}
              language={localized ? locale : "en"}
            />
          )}
        </article>
        {headings.length > 0 && (
          <ReferenceNavigation label={t("docs.onPage")} id="docs-toc" kind="toc">
            <nav className="reference-toc-links" aria-label={t("docs.onPage")}>
              <h2>{t("docs.onPage")}</h2>
              {headings.map((heading, i) => (
                <a
                  className={heading.level > 2 ? "toc-child" : undefined}
                  key={i}
                  href={documentHref(path, heading.id)}
                >
                  {heading.title}
                </a>
              ))}
            </nav>
          </ReferenceNavigation>
        )}
      </div>
    </main>
  );
}
