import metadata from "@/content/metadata.json";
import type { Locale } from "@/content/i18n";

export function updateShareMetadata(locale: Locale) {
  const item = metadata[locale];
  const values = [
    ["name", "description", item.description],
    ["property", "og:description", item.description],
    ["property", "og:locale", item.locale],
    ["property", "og:url", "https://newlines.fun/dison/?lang=" + locale],
    ["name", "twitter:description", item.description],
  ] as const;
  for (const [attribute, key, value] of values) {
    document.head
      .querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
      ?.setAttribute("content", value);
  }
}
