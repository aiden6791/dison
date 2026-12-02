import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ErrorCode, parseResourceOperation } from "../packages/protocol/dist/index.js";
import { executeMutation } from "../packages/core/dist/discord/MutationGateway.js";
import { bootstrap } from "../packages/core/dist/index.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";

const guildId = "11111111111111111";
const channelId = "22222222222222222";
const userId = "33333333333333333";
const target = "44444444444444444";

test("mutation payloads reject unknown fields and malformed IDs", async () => {
  assert.deepEqual(
    parseResourceOperation("channel.create", {
      id: guildId,
      scope: "x",
      name: "test",
      channelType: "text",
    }),
    {
      method: "channel.create",
      id: guildId,
      name: "test",
      channelType: "text",
    },
  );
  assert.throws(() =>
    parseResourceOperation("role.create", {
      id: guildId,
      scope: "x",
      name: "admin",
      permissions: "8",
    }),
  );
  assert.throws(() => parseResourceOperation("member.ban", { id: "bad", scope: "x" }));
  assert.throws(() =>
    parseResourceOperation("webhook.delete", { id: target, scope: "x", channelId, token: "bad" }),
  );
  assert.deepEqual(
    parseResourceOperation("member.timeout", { id: target, scope: "x", durationMs: 60000 }),
    { method: "member.timeout", id: target, durationMs: 60000 },
  );
  assert.throws(() =>
    parseResourceOperation("member.timeout", { id: target, scope: "x", durationMs: 2419200001 }),
  );
  assert.throws(() =>
    parseResourceOperation("permission.role", { id: target, scope: "x", permissions: "-1" }),
  );
  assert.throws(() =>
    parseResourceOperation("channel.move", { id: channelId, scope: "x", categoryId: "bad" }),
  );
  await assert.rejects(executeMutation(undefined, userId, { method: "member.ban", id: target }));
  const guild = {
    members: {
      cache: new Map([[userId, { user: { bot: false }, permissions: { has: () => false } }]]),
      me: { permissions: { has: () => true } },
    },
    channels: { cache: new Map() },
  };
  await assert.rejects(
    executeMutation(guild, userId, {
      method: "channel.create",
      id: guildId,
      name: "test",
      channelType: "text",
    }),
  );
});

test("management operations are scoped and granted across real worker IPC", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-mutations-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, {
    Manage: ["discord.channel.manage", "discord.interaction.reply", "discord.resource.read"],
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  const calls = [];
  manager.setResourceGateway({
    async execute(operation, context) {
      calls.push(operation);
      assert.deepEqual(context, { guildId, userId });
      if (operation.method === "channel.create" || operation.method === "thread.create") {
        return channelId;
      }
      return operation.method === "permission.channel" ? "2048" : null;
    },
  });
  await writeFile(
    join(root, "plugins", "Manage.ts"),
    [
      "/**",
      " * @name Manage",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.channel.manage",
      " * @permission discord.member.manage",
      " * @permission discord.interaction.reply",
      " * @permission discord.resource.read",
      " * @permission discord.message.react",
      " */",
      'import { Dison, PluginBase, Command } from "@dison/sdk";',
      'class Manage extends Command { async execute(ctx) { const api = Dison.getDiscord(); const channel = await api.channels.create(ctx.getGuildId(), "test"); await api.channels.rename(channel, "new"); await api.threads.create(channel, "public"); await api.channels.move(channel, null); const permissions = await api.permissions.getChannel(channel); let denied = false; let reactionDenied = false; try { await api.members.ban(ctx.getUserId()); } catch { denied = true; } try { await api.messages.react(channel, ctx.getUserId(), "👍"); } catch { reactionDenied = true; } await ctx.reply(denied && reactionDenied && permissions.toBigInt() === 2048n ? "denied" : "bad"); } }',
      'export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Manage("manage", "Manage")); } }',
    ].join("\n"),
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  assert.deepEqual(
    await manager.dispatchInteraction({
      kind: "slash",
      name: "manage",
      guildId,
      channelId,
      userId,
      args: [],
      values: [],
      fields: {},
    }),
    ["denied"],
  );
  assert.deepEqual(
    calls.map((call) => call.method),
    ["channel.create", "channel.rename", "thread.create", "channel.move", "permission.channel"],
  );
});

test("new adapter operations deny without a scoped guild and actor permissions", async () => {
  const operations = [
    { method: "member.timeout", id: target, durationMs: 1000 },
    { method: "member.unban", id: target },
    { method: "message.react", id: target, channelId, emoji: "👍" },
    { method: "thread.create", id: channelId, name: "test" },
    { method: "channel.move", id: channelId, categoryId: null },
    { method: "permission.channel", id: channelId },
    { method: "permission.role", id: target, permissions: "8" },
  ];
  for (const operation of operations) {
    const { method, ...params } = operation;
    assert.deepEqual(parseResourceOperation(method, { ...params, scope: "x" }), operation);
    await assert.rejects(executeMutation(undefined, userId, operation));
  }
});

test("role masks enforce actor and bot permissions", async () => {
  const role = {
    id: target,
    managed: false,
    editable: true,
    permissions: { bitfield: 0n, has: () => false },
    async setPermissions(mask) {
      calls.push(mask);
    },
  };
  const calls = [];
  const member = (id, bits) => ({
    id,
    user: { bot: false },
    permissions: { has: (mask) => (bits & mask) === mask },
    roles: { highest: { comparePositionTo: () => 1 } },
  });
  const bits = (1n << 28n) | (1n << 11n);
  const actor = member(userId, bits);
  const bot = member("55555555555555555", bits);
  const guild = {
    id: guildId,
    ownerId: "66666666666666666",
    members: { cache: new Map([[userId, actor]]), me: bot },
    channels: { cache: new Map() },
    roles: { cache: new Map([[target, role]]) },
  };
  await executeMutation(guild, userId, {
    method: "permission.role",
    id: target,
    permissions: "2048",
  });
  await assert.rejects(
    executeMutation(guild, userId, { method: "permission.role", id: target, permissions: "8" }),
  );
  await assert.rejects(
    executeMutation(guild, userId, { method: "permission.role", id: target, permissions: "16" }),
  );
  assert.deepEqual(calls, [2048n]);
});

test("a timed-out scoped operation prevents queued Discord work from starting", async () => {
  const manager = new PluginManager({}, 25);
  const scope = { tail: Promise.resolve(), accepting: true };
  const record = { reply: scope, state: "enabled" };
  const calls = [];
  let complete;
  const first = manager.queueScoped(record, scope, async () => {
    calls.push("first");
    await new Promise((resolve) => {
      complete = resolve;
    });
  });
  const second = manager.queueScoped(record, scope, async () => {
    calls.push("second");
  });
  const results = await Promise.allSettled([first, second]);
  assert.deepEqual(
    results.map((result) => result.status),
    ["rejected", "rejected"],
  );
  assert.equal(results[0].reason.code, ErrorCode.Timeout);
  assert.equal(results[1].reason.code, ErrorCode.Unavailable);
  assert.equal(scope.accepting, false);
  assert.equal(record.reply, undefined);
  assert.deepEqual(calls, ["first"]);
  complete();
  await scope.tail;
  assert.deepEqual(calls, ["first"]);
});
