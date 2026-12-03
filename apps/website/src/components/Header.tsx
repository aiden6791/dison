import { useLocale } from "@/content/i18n";
import { navigation } from "@/content/site";
import { Brand } from "@/components/Brand";
import { LanguageSelector } from "@/components/LanguageSelector";
import { SideDrawer, useMediaQuery } from "@/components/SideDrawer";

export function Header() {
  const { t } = useLocale();
  const compact = useMediaQuery("(max-width: 850px)");
  const links = navigation.map(({ label, href }) => (
    <a key={label} href={href}>
      {t(label)}
      {label === "nav.github" ? " ↗" : ""}
    </a>
  ));

  return (
    <header className="header" id="top">
      <div className="wrap header-inner">
        <Brand />
        {compact ? (
          <SideDrawer id="primary-nav" label={t("common.menu")} triggerClass="menu-toggle">
            <nav className="drawer-primary-nav" aria-label={t("nav.primary")}>
              {links}
            </nav>
          </SideDrawer>
        ) : (
          <nav id="primary-nav" className="nav" aria-label={t("nav.primary")}>
            {links}
          </nav>
        )}
        <LanguageSelector />
      </div>
    </header>
  );
}
