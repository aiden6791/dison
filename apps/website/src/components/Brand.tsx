import { useLocale } from "@/content/i18n";

export function Brand() {
  const { t } = useLocale();
  return (
    <a className="brand" href="#top" aria-label={t("nav.home")}>
      <img
        src={`${import.meta.env.BASE_URL}wordmark.png`}
        alt="DISON by NEWLINES"
        width="800"
        height="245"
      />
    </a>
  );
}
