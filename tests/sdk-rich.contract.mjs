import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { EmbedBuilder, MessageBuilder } from "../packages/sdk/dist/index.js";
import { parseReply } from "../packages/protocol/dist/index.js";
import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

test("rich message payload validation preserves legacy strings and bounds embeds", () => {
  assert.equal(parseReply("hello"), "hello");
  const embed = new EmbedBuilder().setTitle("Title").setColor(0x3c685d).addField("Name", "Value");
  assert.deepEqual(new MessageBuilder().addEmbed(embed).build(), {
    embeds: [
      {
        title: "Title",
        color: 0x3c685d,
        fields: [{ name: "Name", value: "Value", inline: false }],
      },
    ],
  });
  for (const payload of [
    { content: "hi", allowedMentions: { parse: ["everyone"] } },
    { embeds: [{ title: "x".repeat(257) }] },
    { embeds: [{ color: 1 }] },
    { embeds: [{ description: "x".repeat(4000) }, { description: "x".repeat(3000) }] },
  ]) {
    assert.throws(() => parseReply(payload));
  }
});

test("rich reply and resource proxies traverse real worker IPC with scoped capabilities", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-sdk-rich-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, {
    Rich: ["discord.interaction.reply", "discord.resource.read", "discord.channel.send"],
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  const guildId = "11111111111111111";
  const channelId = "22222222222222222";
  const userId = "33333333333333333";
  const messageId = "44444444444444444";
  const calls = [];
  manager.setResourceGateway({
    async execute(operation, context) {
      assert.deepEqual(context, { guildId, userId });
      calls.push(operation);
      if (operation.method === "channel.send") {
        assert.equal(operation.id, channelId);
        assert.equal(operation.content, "sent");
        return messageId;
      }
      if (operation.kind === "guild") {
        return { kind: "guild", id: guildId, name: "Test Guild" };
      }
      if (operation.kind === "channel") {
        return { kind: "channel", id: channelId, guildId, name: "general", channelType: "text" };
      }
      return { kind: "user", id: userId, username: "tester", bot: false };
    },
  });
  await writeFile(
    join(root, "plugins", "Rich.ts"),
    [
      "/**",
      " * @name Rich",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.interaction.reply",
      " * @permission discord.resource.read",
      " * @permission discord.channel.send",
      " */",
      'import { Dison, PluginBase, Command, EmbedBuilder, TextChannel } from "@dison/sdk";',
      'class Info extends Command { async execute(ctx) { const guild = await Dison.getGuild(ctx.getGuildId()); const user = await Dison.getUser(ctx.getUserId()); const channel = await Dison.getChannel(ctx.getChannelId()); if (!(channel instanceof TextChannel)) throw new Error("channel type"); const id = await channel.sendMessage("sent"); await ctx.reply({ embeds: [new EmbedBuilder().setTitle(guild.getName()).setDescription(user.getUsername()).addField(channel.getName(), id)] }); } }',
      'export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Info("info", "Information")); } }',
    ].join("\n"),
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  const action = {
    kind: "slash",
    name: "info",
    guildId,
    userId,
    channelId,
    args: [],
    values: [],
    fields: {},
  };
  assert.deepEqual(await manager.dispatchInteraction(action), [
    {
      embeds: [
        {
          title: "Test Guild",
          description: "tester",
          fields: [{ name: "general", value: messageId, inline: false }],
        },
      ],
    },
  ]);
  assert.equal(calls.length, 4);
  assert.equal(manager.getStates().get("Rich"), "enabled");
});
