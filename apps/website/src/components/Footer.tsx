import { useLocale } from "@/content/i18n";
import { fullName, repository } from "@/content/site";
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
          <a href="/">NEWLINES</a>
          <a href={repository}>GitHub</a>
          <a href="#docs/LICENSE">{t("footer.license")}</a>
        </div>
      </div>
    </footer>
  );
}
