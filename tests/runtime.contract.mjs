import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { Server, bootstrap } from "../packages/core/dist/index.js";

const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;

async function createPlugin(root, name, body, permission = false) {
  const directory = join(root, "plugins", name);
  await mkdir(directory, { recursive: true });
  await writeFile(
    join(directory, "plugin.yml"),
    `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\n${permission ? "permissions: [discord.message.reply]\n" : ""}`,
  );
  await writeFile(
    join(directory, "Main.mjs"),
    `import { Event, EventType, Listener, PluginBase } from ${JSON.stringify(sdk)};\n${body}`,
  );
}

test("worker lifecycle and crash isolation", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-runtime-"));
  const server = new Server(root);

  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });

  await bootstrap(root);

  const trace = join(root, "trace");
  await createPlugin(
    root,
    "Healthy",
    `
    import { appendFileSync } from "node:fs";
    export default class Main extends PluginBase {
      onLoad() { appendFileSync(${JSON.stringify(trace)}, "load\\n"); }
      onEnable() { appendFileSync(${JSON.stringify(trace)}, "enable\\n"); }
      onDisable() { appendFileSync(${JSON.stringify(trace)}, "disable\\n"); }
    }
  `,
  );

  await createPlugin(
    root,
    "Broken",
    `
    export default class Main extends PluginBase {
      onLoad() { process.exit(2); }
    }
  `,
  );

  await server.start();

  assert.equal(server.getState(), "initialized");
  assert.equal(server.getPluginStates().get("Healthy"), "enabled");
  assert.equal(server.getPluginStates().get("Broken"), "failed");

  await server.stop();

  assert.equal(await readFile(trace, "utf8"), "load\nenable\ndisable\n");
  assert.equal(server.getState(), "stopped");
});

test("message crosses worker IPC and returns a reply", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-message-"));
  const { PluginManager } = await import("../packages/core/dist/plugin/PluginManager.js");
  const { PluginLoader } = await import("../packages/core/dist/plugin/PluginLoader.js");
  const { Logger } = await import("../packages/core/dist/logger/Logger.js");

  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, { Ping: ["discord.message.reply"] });

  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });

  await createPlugin(
    root,
    "Ping",
    `
    class PingListener extends Listener {
      async onMessage(event) {
        if (event.getMessage().getContent() === "!ping") {
          await event.getMessage().reply("Pong!");
        }
      }
    }
    Event({ type: EventType.MessageCreate })(PingListener.prototype.onMessage, {
      static: false, private: false
    });
    export default class Main extends PluginBase {
      onEnable() { this.getEventManager().registerListener(new PingListener()); }
    }
  `,
    true,
  );
  await createPlugin(
    root,
    "Denied",
    `
    class DeniedListener extends Listener {
      async onMessage(event) {
        await event.getMessage().reply("not authorized");
      }
    }
    Event({ type: EventType.MessageCreate })(DeniedListener.prototype.onMessage, {
      static: false, private: false
    });
    export default class Main extends PluginBase {
      onEnable() { this.getEventManager().registerListener(new DeniedListener()); }
    }
  `,
    true,
  );

  const loader = new PluginLoader(join(root, "plugins"));
  await manager.load(
    await loader.discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();

  const message = { id: "1", channelId: "2", authorId: "3", content: "!ping" };
  const delivered = [];
  assert.deepEqual(
    await manager.dispatchMessage(message, async (content) => {
      delivered.push(content);
    }),
    ["Pong!"],
  );
  assert.deepEqual(delivered, ["Pong!"]);
  assert.equal(manager.getStates().get("Denied"), "enabled");
  assert.equal(manager.getStates().get("Ping"), "enabled");
  assert.deepEqual(await manager.dispatchMessage({ ...message, content: "other" }), []);
});

test("concurrent worker shutdown invokes onDisable once", { timeout: 15000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-stop-"));
  const { WorkerRuntime } = await import("../packages/core/dist/runtime/WorkerRuntime.js");
  const { PluginLoader } = await import("../packages/core/dist/plugin/PluginLoader.js");
  let runtime;

  t.after(async () => {
    await runtime?.stop(false).catch(() => {});
    await rm(root, { recursive: true, force: true });
  });

  await bootstrap(root);
  const trace = join(root, "trace");

  await createPlugin(
    root,
    "Shutdown",
    `
    import { appendFileSync } from "node:fs";
    import { setTimeout as delay } from "node:timers/promises";
    export default class Main extends PluginBase {
      async onDisable() {
        await delay(50);
        appendFileSync(${JSON.stringify(trace)}, "disable\\n");
      }
    }
  `,
  );

  const loader = new PluginLoader(join(root, "plugins"));
  const [manifest] = await loader.discover(async (_, error) => {
    throw error;
  });
  assert.ok(manifest);
  let exits = 0;
  runtime = new WorkerRuntime(
    manifest,
    5000,
    () => {
      exits += 1;
    },
    async () => null,
  );
  await runtime.load();
  await runtime.enable();

  const first = runtime.stop(true);
  const second = runtime.stop(true);
  assert.equal(first, second);
  await Promise.all([first, second]);
  await runtime.stop(false);

  assert.equal(exits, 1);
  assert.equal(await readFile(trace, "utf8"), "disable\n");
});

test("invalid Core replies fail the request without killing the worker", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-invalid-reply-"));
  const { WorkerRuntime } = await import("../packages/core/dist/runtime/WorkerRuntime.js");
  const { PluginLoader } = await import("../packages/core/dist/plugin/PluginLoader.js");
  let runtime;
  t.after(async () => {
    await runtime?.stop(false).catch(() => {});
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  await createPlugin(
    root,
    "Reply",
    `
    export default class Main extends PluginBase {
      async onEnable() {
        const data = this.getData();
        for (const key of ["oversized", "nonfinite"]) {
          let rejected = false;
          try { await data.get(key); } catch { rejected = true; }
          if (!rejected) throw new Error("Invalid reply accepted");
        }
        if (await data.get("valid") !== 7) throw new Error("Worker unusable");
      }
    }
  `,
  );
  const loader = new PluginLoader(join(root, "plugins"));
  const [manifest] = await loader.discover(async (_, error) => {
    throw error;
  });
  assert.ok(manifest);
  runtime = new WorkerRuntime(
    manifest,
    5000,
    () => {},
    async (request) => {
      if (request.params.key === "oversized") {
        return "x".repeat(262144);
      }
      if (request.params.key === "nonfinite") {
        return Infinity;
      }
      return 7;
    },
  );
  await runtime.load();
  await runtime.enable();
  await runtime.stop(true);
});
