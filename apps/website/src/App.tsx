import { useEffect, useSyncExternalStore } from "react";

import { Footer } from "./components/Footer.js";
import { Header } from "./components/Header.js";
import { LocaleProvider, useLocale } from "./content/i18n.js";
import { ApiReference } from "./pages/ApiReference.js";
import { Home } from "./pages/Home.js";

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
      ? `DISON — ${t("API reference")}`
      : `DISON — ${t("One bot. Independent plugins.")}`;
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
        {t("Skip to content")}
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
