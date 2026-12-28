import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { Server, bootstrap } from "../packages/core/dist/index.js";

const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;

test("a command submitted during autocomplete waits its turn", { timeout: 20000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-queue-"));
  const server = new Server(root);
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  const directory = join(root, "plugins", "Slow");
  await mkdir(directory);
  await writeFile(
    join(directory, "plugin.yml"),
    'name: Slow\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\npermissions: [discord.interaction.reply]\n',
  );
  await writeFile(
    join(root, "dison.yml"),
    "version: 1\nintents: [Guilds]\nstartupTimeoutMs: 30000\nshutdownTimeoutMs: 10000\nrequestTimeoutMs: 10000\nmaxRestarts: 3\nrestartWindowMs: 60000\nlogRetentionDays: 30\npluginGrants:\n  Slow: [discord.interaction.reply]\n",
  );
  await writeFile(
    join(directory, "Main.mjs"),
    `import { Command, PluginBase } from ${JSON.stringify(sdk)};
    class Price extends Command {
      constructor() {
        super("price", "price", [{ name: "name", description: "name", type: "string", required: true, autocomplete: true }]);
      }
      async autocomplete(context) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        const { value } = context.getFocusedOption();
        await context.respondChoices([{ name: value, value }]);
      }
      async execute(context) { await context.reply("price:" + context.getOption("name")); }
    }
    export default class Main extends PluginBase {
      onEnable() { this.getCommandManager().register(new Price()); }
    }`,
  );
  await server.start();
  const base = {
    name: "price",
    userId: "1",
    channelId: "2",
    guildId: "3",
    args: [],
    values: [],
    fields: {},
  };
  const answered = [];
  const type = (value) =>
    server.plugins.dispatchAutocomplete(
      { ...base, kind: "autocomplete", options: { name: value }, focused: { name: "name", value } },
      async (choices) => {
        answered.push(choices[0].value);
      },
    );
  const typing = [type("a"), type("ab"), type("abc")];
  const replies = await server.plugins.dispatchInteraction({
    ...base,
    kind: "slash",
    options: { name: "abc" },
  });
  await Promise.all(typing);
  assert.deepEqual(replies, ["price:abc"]);
  // "ab" was already replaced by "abc" when its turn came.
  assert.deepEqual(answered, ["a", "abc"]);
});
