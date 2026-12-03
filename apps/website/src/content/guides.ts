import type { Locale } from "@/content/i18n";
import guides from "./guides.json";

export function localizedGuides(locale: Locale): Record<string, string> {
  return guides[locale];
}
