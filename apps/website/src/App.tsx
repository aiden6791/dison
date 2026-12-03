import { useEffect, useSyncExternalStore } from "react";

import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LocaleProvider, useLocale } from "@/content/i18n";
import { ApiReference } from "@/pages/ApiReference";
import { Home } from "@/pages/Home";
import { Documentation } from "@/pages/Documentation";
import { documentTitle } from "@/content/documents";
import { localizedGuides } from "@/content/guides";
import { updateShareMetadata } from "@/content/shareMetadata";

function subscribe(callback: () => void): () => void {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getHash(): string {
  return window.location.hash;
}

function Layout() {
  const { t, locale } = useLocale();
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  const api = hash === "#api" || hash.startsWith("#api/");
  const docs = hash === "#docs" || hash.startsWith("#docs/");
  const section = docs ? hash.slice(6) : "";
  useEffect(() => {
    const path = section.split("~")[0] || "guides/start.md";
    const guide = localizedGuides(locale)[path];
    const title = guide?.match(/^#\s+(.+)$/m)?.[1] ?? documentTitle(path);
    updateShareMetadata(locale);
    document.title = api
      ? `DISON — ${t("nav.api")}`
      : docs
        ? `DISON — ${title}`
        : `DISON — ${t("home.title")}`;
  }, [api, docs, section, t, locale]);
  useEffect(() => {
    if (api || docs) {
      const anchor = docs ? section.split("~")[1] : hash.slice(5).split("~")[1];
      if (anchor) {
        try {
          const element = document.getElementById(decodeURIComponent(anchor));
          if (element) element.scrollIntoView();
          else window.scrollTo(0, 0);
        } catch {
          window.scrollTo(0, 0);
        }
        return;
      }
      window.scrollTo(0, 0);
      return;
    }
    const id = hash.slice(1);
    if (id) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, [hash, api, docs, section]);

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          if (api || docs) {
            event.preventDefault();
            document.getElementById("main")?.focus();
          }
        }}
      >
        {t("common.skip")}
      </a>
      <Header />
      {api ? (
        <ApiReference section={hash.slice(5)} />
      ) : docs ? (
        <Documentation section={section} />
      ) : (
        <Home />
      )}
      <Footer />
    </>
  );
}

export function App() {
  return (
    <LocaleProvider>
      <Layout />
    </LocaleProvider>
  );
}
