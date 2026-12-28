import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { bootstrap, runPluginScenario } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";
import {
  readPluginResource,
  savePluginResource,
} from "../packages/core/dist/plugin/PluginResource.js";
import { PluginWatcher } from "../packages/cli/dist/devtools/PluginWatcher.js";
import { parseGatewayEvent } from "../packages/protocol/dist/index.js";
import { createGatewayEvent } from "../packages/sdk/dist/index.js";

const guildId = "11111111111111111";
const channelId = "22222222222222222";
const userId = "33333333333333333";
const id = "44444444444444444";
const action = { guildId, channelId, userId, args: [], values: [], fields: {} };

test("official reference plugins route through real workers and bounded background grants", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-official-"));
  const sent = [];
  const manager = new PluginManager(new Logger(root), 5000, {
    News: ["discord.background.send"],
    Welcome: ["discord.background.send"],
    Statistics: ["discord.interaction.reply", "discord.message.reply"],
    Moderation: ["discord.interaction.reply", "discord.resource.read", "discord.member.manage"],
    ControlPanel: ["discord.interaction.reply", "discord.message.reply"],
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  manager.setDataRoot(join(root, "plugin-data"));
  manager.setBackgroundChannels({ Welcome: [{ guildId, channelId }] });
  manager.setResourceGateway({
    execute: async (operation) => {
      if (operation.method === "resource.get" && operation.kind === "member") {
        return {
          kind: "member",
          id: operation.id,
          guildId,
          username: "Moderator",
          bot: false,
          displayName: "Moderator",
          roleIds: [],
          permissions: (1n << 40n).toString(),
        };
      }
      if (operation.method === "member.timeout") {
        sent.push(operation);
        return null;
      }
      throw new Error("Unexpected resource operation");
    },
    sendBackground: async (guild, channel, content) => {
      sent.push({ guild, channel, content });
      return id;
    },
  });
  for (const name of ["News", "Welcome", "Moderation", "Statistics", "ControlPanel"]) {
    await copyFile(
      new URL("../official-plugins/" + name + ".ts", import.meta.url),
      join(root, "plugins", name + ".ts"),
    );
  }
  await mkdir(join(root, "plugin-data", "welcome"), { recursive: true });
  await writeFile(
    join(root, "plugin-data", "welcome", "config.json"),
    JSON.stringify({ guildId, channelId, message: "Hello {name}" }),
  );
  const loader = new PluginLoader(join(root, "plugins"));
  await manager.load(
    await loader.discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  assert.deepEqual([...manager.getStates().values()], Array(5).fill("enabled"));
  await manager.dispatchEvent({ type: "guildMemberAdd", guildId, userId, username: "Test" });
  assert.deepEqual(sent[0], { guild: guildId, channel: channelId, content: "Hello Test" });
  await manager.dispatchEvent({
    type: "guildMemberAdd",
    guildId,
    userId,
    username: "Rate limited",
  });
  assert.equal(sent.length, 1);
  await manager.dispatchEvent({
    type: "guildMemberAdd",
    guildId: id,
    userId,
    username: "Wrong guild",
  });
  assert.equal(sent.length, 1);

  await manager.dispatchMessage({ id, guildId, channelId, authorId: userId, content: "hello" });
  assert.deepEqual(await manager.dispatchInteraction({ ...action, kind: "slash", name: "stats" }), [
    "Observed messages: 1",
  ]);
  assert.deepEqual(
    await manager.dispatchInteraction({
      ...action,
      kind: "slash",
      name: "timeout",
      options: { member: id, seconds: 5 },
    }),
    ["Timeout applied."],
  );
  assert.equal(sent[1].method, "member.timeout");
  assert.equal(sent[1].durationMs, 5000);
  const edited = [];
  const followed = [];
  const response = {
    defer: async () => {},
    edit: async (content) => {
      edited.push(content);
    },
    followUp: async (content) => {
      followed.push(content);
    },
  };
  await manager.dispatchInteraction(
    { ...action, kind: "slash", name: "panel" },
    undefined,
    undefined,
    response,
  );
  assert.equal(edited[0].content, "Choose an action.");
  await manager.dispatchInteraction(
    { ...action, kind: "select", name: "panel:theme", values: ["dark"] },
    undefined,
    undefined,
    response,
  );
  assert.equal(edited[1], "Theme saved.");
  assert.deepEqual(followed, ["The selection is stored in this plugin."]);
  const modals = [];
  await manager.dispatchInteraction(
    { ...action, kind: "button", name: "panel:edit" },
    undefined,
    async (modal) => {
      modals.push(modal);
    },
  );
  assert.equal(modals[0].custom_id, "panel:form");
  assert.deepEqual(
    await manager.dispatchInteraction({
      ...action,
      kind: "modal",
      name: "panel:form",
      fields: { name: "Test" },
    }),
    ["Saved."],
  );
  await delay(150);
  assert.equal(manager.getStates().get("News"), "enabled");
  assert.equal(sent.length, 2);
  const config = JSON.parse(
    await readFile(join(root, "plugin-data", "controlpanel", "data.json"), "utf8"),
  );
  assert.deepEqual(config, { theme: "dark", name: "Test" });
});

test("resource reads reject traversal and watcher fingerprints change with source only", async (t) => {
  // Core passes canonical resource roots (see PluginLoader); macOS tmpdir() is a symlink.
  const root = await realpath(await mkdtemp(join(tmpdir(), "dison-resource-watch-")));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "resources"));
  await writeFile(join(root, "resources", "default.txt"), "hello");
  assert.equal(await readPluginResource(join(root, "resources"), "default.txt"), "hello");
  await assert.rejects(readPluginResource(join(root, "resources"), "../secret.txt"));
  await assert.rejects(readPluginResource(undefined, "default.txt"));
  assert.equal(
    await savePluginResource(
      join(root, "resources"),
      root,
      "Example",
      "default.txt",
      "nested/default.txt",
    ),
    true,
  );
  assert.equal(
    await savePluginResource(
      join(root, "resources"),
      root,
      "Example",
      "default.txt",
      "nested/default.txt",
    ),
    false,
  );
  assert.equal(
    await readFile(join(root, "example", "resources", "nested", "default.txt"), "utf8"),
    "hello",
  );
  await assert.rejects(
    savePluginResource(join(root, "resources"), root, "Example", "default.txt", "../escape.txt"),
  );
  await mkdir(join(root, "src"));
  await writeFile(join(root, "plugin.yml"), "name: Test");
  await writeFile(join(root, "src", "Main.ts"), "first");
  const watcher = new PluginWatcher(root, root);
  const before = await watcher.fingerprint();
  await writeFile(join(root, "unwatched.txt"), "ignored");
  assert.equal(await watcher.fingerprint(), before);
  await writeFile(join(root, "src", "Main.ts"), "changed");
  assert.notEqual(await watcher.fingerprint(), before);
});

test("scenario runner executes disposable real workers", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-scenario-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const plugin = join(root, "Echo.ts");
  await writeFile(
    plugin,
    [
      "/**",
      " * @name Echo",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.message.reply",
      " */",
      'import { Command, PluginBase } from "@dison/sdk";',
      'class Echo extends Command { async execute(ctx) { await ctx.reply(ctx.getArgs().join(" ")); } }',
      'export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Echo("echo", "Echo")); } }',
    ].join("\n"),
  );
  const scenario = {
    grants: { Echo: ["discord.message.reply"] },
    steps: [
      {
        kind: "message",
        input: { id, channelId, authorId: userId, content: "!echo ok" },
        expected: ["ok"],
      },
    ],
  };
  assert.deepEqual(await runPluginScenario(plugin, scenario), {
    plugin: "Echo",
    passed: 1,
    mockOnly: true,
  });
  scenario.steps[0].expected = ["wrong"];
  await assert.rejects(runPluginScenario(plugin, scenario));
});

test("expanded guild event DTOs validate and create typed SDK events", () => {
  const reaction = createGatewayEvent(
    parseGatewayEvent({
      type: "messageReactionAdd",
      guildId,
      channelId,
      messageId: id,
      userId,
      emoji: "👍",
    }),
  );
  assert.equal(reaction.getEmoji(), "👍");
  assert.equal(reaction.getMessageId(), id);
  assert.throws(() =>
    parseGatewayEvent({
      type: "messageReactionRemove",
      guildId,
      channelId,
      messageId: id,
      userId,
      emoji: "",
    }),
  );
  const member = createGatewayEvent(
    parseGatewayEvent({ type: "guildMemberUpdate", guildId, userId, displayName: "New" }),
  );
  assert.equal(member.getDisplayName(), "New");
  const channel = createGatewayEvent(
    parseGatewayEvent({ type: "channelUpdate", guildId, channelId, name: "new" }),
  );
  assert.equal(channel.getName(), "new");
});
