import { useLocale } from "@/content/i18n";
import { useState } from "react";

import { installers } from "@/content/examples";
import { repository, source } from "@/content/site";
import { CopyButton } from "@/components/CopyButton";

export function Installation() {
  const { t } = useLocale();
  const [platform, setPlatform] = useState<"posix" | "windows">("posix");
  const installer = installers.find((item) => item.id === platform) ?? installers[0];

  return (
    <section className="guide" id="install" aria-labelledby="install-title">
      <div className="guide-intro">
        <h2 id="install-title">{t("install.title")}</h2>
        <p>
          {t(
            "install.prerequisites",
          )}
        </p>
        <div className="guide-links">
          <a className="text-link" href={`${repository}/archive/refs/heads/main.zip`}>
            {t("install.download")} ↓
          </a>
          <a className="text-link" href={`${source}/docs/INSTALLATION.md`}>
            {t("install.guide")} ↗
          </a>
        </div>
        <p className="small-note">
          {t("install.note")}
        </p>
      </div>
      <div className="install-body">
        <div className="platforms" role="group" aria-label={t("install.os")}>
          {installers.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={platform === item.id}
              onClick={() => setPlatform(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="terminal">
          <header>
            <span>{t(installer.shell)}</span>
            <CopyButton
              key={platform}
              value={installer.code}
              label={t("install.copy")}
            />
          </header>
          <pre tabIndex={0}>
            <code>{installer.code}</code>
          </pre>
        </div>
        <div className="terminal-note">
          <span>{t("install.otherTerminal")}</span>
          <code>{installer.status}</code>
          <code>{installer.stop}</code>
        </div>
        <p className="small-note">
          {t(
            "install.liveNote",
          )}{" "}
          <a href={`${source}/docs/LIVE-QA.md`}>{t("install.liveSetup")} ↗</a>
        </p>
      </div>
    </section>
  );
}
