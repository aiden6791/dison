import { installCommands } from "../content/examples.js";
import { source } from "../content/site.js";
import { CopyButton } from "./CopyButton.js";

export function Installation() {
  return (
    <section className="guide" id="install">
      <div>
        <h2>Getting started</h2>
        <p>
          Build from the source repository. npm packages are not yet published; installation and
          runtime verification are ongoing.
        </p>
        <a className="text-link" href={`${source}/docs/RUNNING.md`}>
          Installation guide ↗
        </a>
      </div>
      <div className="terminal">
        <header>
          <span>Terminal</span>
          <CopyButton value={installCommands} />
        </header>
        <pre tabIndex={0}>
          <code>{installCommands}</code>
        </pre>
      </div>
    </section>
  );
}
