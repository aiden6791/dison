import { useEffect, useSyncExternalStore } from "react";

import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { LocaleProvider, useLocale } from "@/content/i18n";
import { ApiReference } from "@/pages/ApiReference";
import { Home } from "@/pages/Home";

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
  useEffect(() => {
    document.title = api
      ? `DISON — ${t("nav.api")}`
      : `DISON — ${t("home.title")}`;
  }, [api, t]);
  useEffect(() => {
    if (api) {
      window.scrollTo(0, 0);
      return;
    }
    const id = hash.slice(1);
    if (id) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, [hash, api]);

  return (
    <>
      <a
        className="skip-link"
        href="#main"
        onClick={(event) => {
          if (api) {
            event.preventDefault();
            document.getElementById("main")?.focus();
          }
        }}
      >
        {t("common.skip")}
      </a>
      <Header />
      {api ? <ApiReference section={hash.slice(5)} /> : <Home />}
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
