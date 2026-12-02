import { source } from "../content/site.js";

export function Architecture() {
  return (
    <section className="arch" id="architecture">
      <div>
        <h2>Architecture</h2>
        <p>
          One Core owns the discord.js client and token. Plugin workers use the SDK and scoped IPC.
          Process isolation is not a security sandbox.
        </p>
        <a className="text-link" href={`${source}/docs/ARCHITECTURE.md`}>
          Read the architecture ↗
        </a>
      </div>
      <div className="diagram" aria-label="Architecture diagram">
        <div className="node wide">Discord Gateway / REST</div>
        <div className="connector" aria-hidden="true">
          │
        </div>
        <div className="node core wide">DISON Core · discord.js</div>
        <div className="connector">Validated JSON-RPC / IPC</div>
        {["A", "B", "C"].map((worker) => (
          <div key={worker} className="node worker">
            Worker {worker}
            <br />
            SDK · Plugin
          </div>
        ))}
      </div>
    </section>
  );
}
