import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

test("native discord.js builders and adapter use canonical runtime and checked IPC", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-native-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, {
    Native: ["discord.interaction.reply", "discord.channel.send", "discord.message.read"],
  });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  const guildId = "11111111111111111";
  const channelId = "22222222222222222";
  const userId = "33333333333333333";
  const id = "44444444444444444";
  const calls = [];
  manager.setResourceGateway({
    async execute(operation, context) {
      assert.deepEqual(context, { guildId, userId });
      calls.push(operation);
      if (operation.method === "message.fetch") {
        assert.equal(operation.channelId, channelId);
        return { id, channelId, guildId, authorId: userId, authorBot: false, content: "native" };
      }
      assert.equal(operation.method, "channel.send");
      assert.equal(operation.content.embeds[0].title, "native");
      return id;
    },
  });
  await writeFile(
    join(root, "plugins", "Native.ts"),
    [
      "/**",
      " * @name Native",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.interaction.reply",
      " * @permission discord.channel.send",
      " * @permission discord.message.read",
      " */",
      'import { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle } from "discord.js";',
      'import { Dison, PluginBase, Command, InteractionHandler } from "@dison/sdk";',
      'class Read extends Command { async execute(ctx) { const d = Dison.getDiscord(); const m = await d.messages.fetch(ctx.getChannelId(), "44444444444444444"); const embed = new EmbedBuilder().setTitle(m.content); await d.channels.send(ctx.getChannelId(), { embeds: [embed] }); await ctx.reply({ embeds: [embed], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("native:edit").setLabel("Edit").setStyle(ButtonStyle.Primary))] }); } }',
      'class Edit extends InteractionHandler { async execute(ctx) { await ctx.showModal(new ModalBuilder().setCustomId("native:form").setTitle("Edit").addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("value").setLabel("Value").setStyle(TextInputStyle.Short)))); } }',
      'class Form extends InteractionHandler { async execute(ctx) { await ctx.reply(ctx.getField("value")); } }',
      'export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Read("read", "Read")); this.getInteractionManager().registerAll([new Edit("button", "native:edit", true), new Form("modal", "native:form")]); } }',
    ].join("\n"),
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  assert.equal(manager.getStates().get("Native"), "enabled");
  const base = { guildId, channelId, userId, args: [], values: [], fields: {} };
  const replies = await manager.dispatchInteraction({ ...base, kind: "slash", name: "read" });
  assert.equal(replies[0].embeds[0].title, "native");
  assert.equal(replies[0].components[0].components[0].custom_id, "native:edit");
  assert.equal(calls.length, 2);
  let modal;
  await manager.dispatchInteraction(
    { ...base, kind: "button", name: "native:edit" },
    undefined,
    async (value) => {
      modal = value;
    },
  );
  assert.equal(modal.custom_id, "native:form");
  assert.deepEqual(
    await manager.dispatchInteraction({
      ...base,
      kind: "modal",
      name: "native:form",
      fields: { value: "saved" },
    }),
    ["saved"],
  );
});
