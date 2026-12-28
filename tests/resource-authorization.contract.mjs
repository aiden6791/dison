import assert from "node:assert/strict";
import { test } from "node:test";

import { DiscordResourceGateway } from "../packages/core/dist/discord/ResourceGateway.js";
import { ErrorCode } from "../packages/protocol/dist/index.js";

const guildId = "11111111111111111";
const channelId = "22222222222222222";
const userId = "33333333333333333";
const messageId = "44444444444444444";
const botId = "55555555555555555";
const view = 1n << 10n;
const send = 1n << 11n;
const history = 1n << 16n;

test("resource gateway checks actor permissions before Discord side effects", async () => {
  const actor = { id: userId, user: { bot: false } };
  const bot = { id: botId };
  let actorBits = 0n;
  let botBits = view | send | history;
  const calls = [];
  const channel = {
    id: channelId,
    guildId,
    name: "private",
    type: 0,
    permissionsFor(member) {
      return {
        has(flags) {
          const mask = Array.isArray(flags) ? flags.reduce((a, b) => a | b, 0n) : flags;
          const bits = member.id === userId ? actorBits : botBits;
          return (bits & mask) === mask;
        },
      };
    },
    messages: {
      async fetch() {
        calls.push("fetch");
        return {
          id: messageId,
          channelId,
          author: { id: botId, bot: true },
          content: "private",
        };
      },
    },
    async send() {
      calls.push("send");
      return { id: messageId };
    },
  };
  const guild = {
    id: guildId,
    members: { cache: new Map([[userId, actor]]), me: bot },
    channels: { cache: new Map([[channelId, channel]]) },
  };
  const client = {
    isReady: () => true,
    guilds: { cache: new Map([[guildId, guild]]) },
  };
  const gateway = new DiscordResourceGateway(client);
  const context = { guildId, userId };
  const read = { method: "message.fetch", id: messageId, channelId };
  const write = { method: "channel.send", id: channelId, content: "test" };
  const snapshot = { method: "resource.get", id: channelId, kind: "channel" };
  await assert.rejects(gateway.execute(read, context), { code: ErrorCode.PermissionDenied });
  await assert.rejects(gateway.execute(write, context), { code: ErrorCode.PermissionDenied });
  assert.equal(await gateway.execute(snapshot, context), null);
  assert.deepEqual(calls, []);
  actorBits = view | history;
  assert.equal((await gateway.execute(read, context)).content, "private");
  await assert.rejects(gateway.execute(write, context), { code: ErrorCode.PermissionDenied });
  actorBits |= send;
  assert.equal(await gateway.execute(write, context), messageId);
  assert.equal((await gateway.execute(snapshot, context)).id, channelId);
  botBits = 0n;
  await assert.rejects(gateway.execute(read, context), { code: ErrorCode.PermissionDenied });
  await assert.rejects(gateway.execute(write, context), { code: ErrorCode.PermissionDenied });
  botBits = view | send | history;
  guild.members.cache.clear();
  await assert.rejects(gateway.execute(read, context), { code: ErrorCode.PermissionDenied });
  assert.equal(await gateway.execute(snapshot, context), null);
  assert.deepEqual(calls, ["fetch", "send"]);
});

test("background forum delivery creates one titled post with mentions disabled", async () => {
  const posts = [];
  let writable = false;
  const forum = {
    type: 15,
    permissionsFor: () => ({ has: () => writable }),
    threads: {
      async create(post) {
        posts.push(post);
        return { id: messageId };
      },
    },
  };
  const guild = { members: { me: {} }, channels: { cache: new Map([[channelId, forum]]) } };
  const gateway = new DiscordResourceGateway({
    isReady: () => true,
    guilds: { cache: new Map([[guildId, guild]]) },
  });
  const content = "Weekly IPO schedule\nCompany · Monday";
  await assert.rejects(gateway.sendBackground(guildId, channelId, content), {
    code: ErrorCode.PermissionDenied,
  });
  assert.equal(posts.length, 0);
  writable = true;
  assert.equal(await gateway.sendBackground(guildId, channelId, content), messageId);
  assert.deepEqual(posts, [
    {
      name: "Weekly IPO schedule",
      message: { content, allowedMentions: { parse: [], repliedUser: false } },
    },
  ]);
});
