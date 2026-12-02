import { useState } from "react";

import { installers } from "../content/examples.js";
import { repository, source } from "../content/site.js";
import { CopyButton } from "./CopyButton.js";

export function Installation() {
  const [platform, setPlatform] = useState<"posix" | "windows">("posix");
  const installer = installers.find((item) => item.id === platform) ?? installers[0];

  return (
    <section className="guide" id="install" aria-labelledby="install-title">
      <div className="guide-intro">
        <h2 id="install-title">Installation</h2>
        <p>
          Build from source using the included installer. Requires Node.js 22.12+ within Node 22,
          npm and Git.
        </p>
        <div className="guide-links">
          <a className="text-link" href={`${repository}/archive/refs/heads/main.zip`}>
            Download source ↓
          </a>
          <a className="text-link" href={`${source}/docs/INSTALLATION.md`}>
            Installation guide ↗
          </a>
        </div>
        <p className="small-note">
          No global pnpm installation required. npm packages are not published yet.
        </p>
      </div>
      <div className="install-body">
        <div className="platforms" role="group" aria-label="Operating system">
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
            <span>{installer.shell}</span>
            <CopyButton key={platform} value={installer.code} label="Copy installation commands" />
          </header>
          <pre tabIndex={0}>
            <code>{installer.code}</code>
          </pre>
        </div>
        <div className="terminal-note">
          <span>In another terminal</span>
          <code>{installer.status}</code>
          <code>{installer.stop}</code>
        </div>
        <p className="small-note">
          Mock mode needs no Discord token. For live mode, configure <code>.runtime/.env</code> and{" "}
          <code>dison.yml</code>. <a href={`${source}/docs/LIVE-QA.md`}>Live setup ↗</a>
        </p>
      </div>
    </section>
  );
}
