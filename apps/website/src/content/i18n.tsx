import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

import en from "@/locales/en.json";
import ja from "@/locales/ja.json";
import ko from "@/locales/ko.json";
import ru from "@/locales/ru.json";
import es from "@/locales/es.json";

export const languages = ["en", "ja", "ko", "ru", "es"] as const;
export type Locale = (typeof languages)[number];

const dictionaries = { en, ja, ko, ru, es };
type Dictionary = typeof en;
type ApiText = {
  description: string;
  requirements: string;
  methods: Record<string, string>;
};

function initialLocale(): Locale {
  const value = new URL(window.location.href).searchParams.get("lang");
  const explicit = languages.find((language) => language === value);
  if (explicit) return explicit;
  try {
    const saved = localStorage.getItem("dison.language");
    const preferred = languages.find((language) => language === saved);
    if (preferred) return preferred;
  } catch {
    /* storage is optional */
  }
  for (const preference of navigator.languages?.length
    ? navigator.languages
    : [navigator.language]) {
    const found = languages.find((language) => language === preference.toLowerCase().split("-")[0]);
    if (found) return found;
  }
  return "en";
}

const Context = createContext<{
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
  apiText: (id: string) => ApiText;
}>({
  locale: "en",
  setLocale: (): void => {
    throw new Error("Missing locale provider");
  },
  t: (): string => {
    throw new Error("Missing locale provider");
  },
  apiText: (): ApiText => {
    throw new Error("Missing locale provider");
  },
});

export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState(initialLocale);
  const dictionary: Dictionary = dictionaries[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    const url = new URL(window.location.href);
    url.searchParams.set("lang", locale);
    try {
      localStorage.setItem("dison.language", locale);
    } catch {
      /* storage is optional */
    }
    window.history.replaceState(window.history.state, "", url);
  }, [locale]);

  function t(key: string): string {
    const value = dictionary.ui[key as keyof Dictionary["ui"]];
    if (value === undefined) {
      throw new Error("Missing translation: " + key);
    }
    return value;
  }

  function apiText(id: string): ApiText {
    const value = dictionary.api[id as keyof Dictionary["api"]];
    if (!value) {
      throw new Error("Missing API translation: " + id);
    }
    return value;
  }

  return <Context.Provider value={{ locale, setLocale, t, apiText }}>{children}</Context.Provider>;
}

export function useLocale() {
  return useContext(Context);
}
