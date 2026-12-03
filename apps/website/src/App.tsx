import { useEffect, useSyncExternalStore } from "react";

import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LocaleProvider, useLocale } from "@/content/i18n";
import { ApiReference } from "@/pages/ApiReference";
import { Home } from "@/pages/Home";
import { Documentation } from "@/pages/Documentation";
import { documentTitle } from "@/content/documents";

function subscribe(callback: () => void): () => void {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

function getHash(): string {
  return window.location.hash;
}

function Layout() {
  const { t } = useLocale();
  const hash = useSyncExternalStore(subscribe, getHash, () => "");
  const api = hash === "#api" || hash.startsWith("#api/");
  const docs = hash === "#docs" || hash.startsWith("#docs/");
  const section = docs ? hash.slice(6) : "";
  useEffect(() => {
    document.title = api ? `DISON — ${t("nav.api")}` : docs ? `DISON — ${documentTitle(section.split("~")[0] || "README.md")}` : `DISON — ${t("home.title")}`;
  }, [api, docs, section, t]);
  useEffect(() => {
    if (api || docs) {
      const anchor = docs ? section.split("~")[1] : undefined;
      if (anchor) {
        try { document.getElementById(decodeURIComponent(anchor))?.scrollIntoView(); } catch { window.scrollTo(0, 0); }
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
      {api ? <ApiReference section={hash.slice(5)} /> : docs ? <Documentation section={section} /> : <Home />}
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
