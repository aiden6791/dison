import { useLocale } from "../content/i18n.js";
import { fullName, repository, source } from "../content/site.js";
import { Brand } from "./Brand.js";

export function Footer() {
  const { t } = useLocale();
  return (
    <footer className="footer">
      <div className="wrap footer-inner">
        <Brand />
        <span>
          {fullName}
          <br />
          {t("Open source under Apache License 2.0.")}
        </span>
        <div className="footerlinks">
          <a href={repository}>GitHub</a>
          <a href={`${source}/LICENSE`}>{t("License")}</a>
        </div>
      </div>
    </footer>
  );
}
