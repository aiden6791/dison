import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { Bot } from "../packages/core/dist/discord/Bot.js";

const { Client } = createRequire(new URL("../packages/core/package.json", import.meta.url))(
  "discord.js",
);
const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;
const main = fileURLToPath(new URL("../packages/core/dist/main.js", import.meta.url));
const guildId = "12345678901234567";
const channelId = "22345678901234567";

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), "dison-errors-"));
  const servers = [];
  t.after(async () => {
    await Promise.all(servers.map((server) => server.stop()));
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  return { root, servers };
}

test("startup names the setting to fix without echoing its value", async (t) => {
  const { root } = await workspace(t);
  const path = join(root, "dison.yml");
  const valid = await readFile(path, "utf8");
  const start = (...args) =>
    spawnSync(process.execPath, [main, ...args], {
      cwd: root,
      env: { PATH: process.env.PATH },
      encoding: "utf8",
      timeout: 20000,
    });

  assert.match(start().stderr, /No bot token; set DISCORD_TOKEN in \.env/);
  await writeFile(path, valid + "\ncommandGuildId: leaked-secret\n");
  const invalid = start("--mock");
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /Invalid dison\.yml configuration: .*commandGuildId/);
  await writeFile(path, valid + "\nbroken: [leaked-secret\n");
  const syntax = start("--mock");
  assert.match(syntax.stderr, /YAML syntax error at line \d+/);
  assert.doesNotMatch(invalid.stderr + syntax.stderr, /leaked-secret/);
});

test("a refused Discord login explains the cause", async (t) => {
  const { root } = await workspace(t);
  let failure = Object.assign(new Error("secret detail"), { code: "TokenInvalid" });
  t.mock.method(Client.prototype, "login", async () => {
    throw failure;
  });
  await assert.rejects(
    new Server(root, [], "token-a").start(),
    /DISCORD_TOKEN: Discord rejected this token/,
  );
  failure = new Error("Used disallowed intents");
  await assert.rejects(
    new Server(root, [], "token-a").start(),
    /DISCORD_TOKEN: .*Privileged Gateway Intents/,
  );
  const log = await readFile(join(root, "logs", "core.log"), "utf8");
  assert.match(log, /Discord rejected this token; copy it again/);
  assert.doesNotMatch(log, /secret detail|REDACTED/);
});

test("rejections name the missing grant or channel and failures reach the log", async (t) => {
  const { root, servers } = await workspace(t);
  t.mock.method(Bot.prototype, "connect", async () => {});
  let config = await readFile(join(root, "dison.yml"), "utf8");
  config += "pluginGrants:\n  Open: [discord.background.send, discord.interaction.reply]\n";
  config += "  Closed: [discord.interaction.reply]\n";
  await writeFile(join(root, "dison.yml"), config);
  for (const name of ["Open", "Closed"]) {
    const directory = join(root, "plugins", name);
    await mkdir(directory);
    await writeFile(
      join(directory, "plugin.yml"),
      `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\npermissions: [discord.background.send, discord.interaction.reply]\n`,
    );
    await writeFile(
      join(directory, "Main.mjs"),
      `import { Command, PluginBase } from ${JSON.stringify(sdk)};
      class Send extends Command {
        constructor(plugin) { super(${JSON.stringify(name.toLowerCase())}, "send"); this.plugin = plugin; }
        async execute(context) {
          try {
            await this.plugin.getBackgroundMessenger().send("${guildId}", "${channelId}", "hi");
          } catch (error) { await context.reply(error.message); }
        }
      }
      class Crash extends Command {
        async execute() { throw new Error("quote feed changed token-a"); }
      }
      export default class Main extends PluginBase {
        onEnable() {
          this.getCommandManager().register(new Send(this));
          this.getCommandManager().register(new Crash("crash-${name.toLowerCase()}", "crash"));
        }
      }`,
    );
  }
  const server = new Server(root, [], "token-a");
  servers.push(server);
  await server.start();
  const run = async (name) =>
    (
      await server.plugins.dispatchInteraction({
        kind: "slash",
        name,
        userId: "1",
        channelId: "2",
        guildId,
        args: [],
        values: [],
        fields: {},
        options: {},
      })
    )[0];
  assert.match(await run("open"), new RegExp(`${channelId} .*backgroundChannels\\.Open`));
  assert.match(await run("closed"), /discord\.background\.send .*pluginGrants\.Closed/);
  await run("crash-open");
  const log = await readFile(join(root, "logs", "core.log"), "utf8");
  assert.match(log, /Plugin plugin\.action failed: Open: quote feed changed \[REDACTED\]/);
});
