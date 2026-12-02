import { useEffect, useSyncExternalStore } from "react";

import { Footer } from "./components/Footer.js";
import { Header } from "./components/Header.js";
import { LocaleProvider, useLocale } from "./content/i18n.js";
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
  useEffect(() => {
    const id = hash.slice(1);
    if (id) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, [hash]);

  return (
    <>
      <a className="skip-link" href="#main">{t("Skip to content")}</a>
      <Header />
      <Home />
      <Footer />
    </>
  );
}

export function App() {
  return <LocaleProvider><Layout /></LocaleProvider>;
}
