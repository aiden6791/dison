import { useSyncExternalStore } from "react";

import { Architecture } from "../components/Architecture.js";
import { CodeExample } from "../components/CodeExample.js";
import { Installation } from "../components/Installation.js";
import { documentation, source } from "../content/site.js";

const mobileQuery = "(max-width: 700px)";

function subscribe(listener: () => void): () => void {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function getMobile(): boolean {
  return window.matchMedia(mobileQuery).matches;
}

function Introduction() {
  return (
    <div className="hero-intro">
      <h1>
        Discord plugin
        <br />
        framework.
      </h1>
      <p className="lead">
        Develop and run independent plugins for a single Discord bot with TypeScript.
      </p>
      <div className="buttons">
        <a className="btn primary" href="#install">
          Get started <span>→</span>
        </a>
        <a className="btn secondary" href="#docs">
          Documentation <span>↗</span>
        </a>
      </div>
      <p className="micro">TypeScript · Node.js · Apache-2.0</p>
    </div>
  );
}

function Features() {
  return (
    <section className="principles-section" aria-labelledby="principles">
      <h2 id="principles">Core features</h2>
      <div className="features">
        <article className="feature">
          <h3>Plugin SDK</h3>
          <p>Object-oriented lifecycle, event handlers and Discord operations.</p>
        </article>
        <article className="feature">
          <h3>Independent workers</h3>
          <p>Each plugin runs in a separate process. The core manages the Discord connection.</p>
        </article>
        <article className="feature">
          <h3>Command-line tools</h3>
          <p>Create projects, build plugins and manage the running core from the terminal.</p>
        </article>
      </div>
    </section>
  );
}

export function Home() {
  const mobile = useSyncExternalStore(subscribe, getMobile, () => false);

  return (
    <main className="wrap" id="main">
      {mobile ? (
        <>
          <Introduction />
          <Installation />
          <CodeExample />
        </>
      ) : (
        <section className="hero">
          <Introduction />
          <CodeExample />
        </section>
      )}
      <Features />
      <Architecture />
      {!mobile && <Installation />}
      <section id="docs">
        <h2>Documentation</h2>
        <div className="docslinks">
          {documentation.map(({ label, href }) => (
            <a key={label} href={href}>
              {label}
              <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
      </section>
      <section className="release" id="releases">
        <div>
          <h3>Releases</h3>
          <p>
            No stable release has been published. Follow the roadmap for development and release
            information.
          </p>
        </div>
        <a className="text-link" href={`${source}/docs/ROADMAP.md`}>
          View roadmap ↗
        </a>
      </section>
    </main>
  );
}
