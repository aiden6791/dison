import { useLocale } from "@/content/i18n";
import { fullName, repository, source } from "@/content/site";
import { Brand } from "@/components/Brand";

export function Footer() {
  const { t } = useLocale();
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <Brand />
        <span>
          {fullName}
          <br />
          {t("footer.note")}
        </span>
        <div className="footerlinks">
          <a href={repository}>GitHub</a>
          <a href={`${source}/LICENSE`}>{t("footer.license")}</a>
        </div>
      </div>
    </footer>
  );
}
