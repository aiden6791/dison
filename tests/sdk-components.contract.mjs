import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  ActionRowBuilder,
  ButtonBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
} from "../packages/sdk/dist/index.js";
import { bootstrap } from "../packages/core/dist/index.js";
import { Logger } from "../packages/core/dist/logger/Logger.js";
import { PluginLoader } from "../packages/core/dist/plugin/PluginLoader.js";
import { PluginManager } from "../packages/core/dist/plugin/PluginManager.js";

test("component and modal builders enforce structural limits", () => {
  const row = new ActionRowBuilder().add(new ButtonBuilder("ok", "OK"));
  assert.equal(row.toJSON().components[0].custom_id, "ok");
  assert.throws(() => row.add(new StringSelectMenuBuilder("choice").addOption("A", "a")).toJSON());
  assert.throws(() =>
    new ModalBuilder("edit", "Edit")
      .addInput(new TextInputBuilder("x", "X"))
      .addInput(new TextInputBuilder("x", "X"))
      .toJSON(),
  );
});

test("command options, components and modal responses traverse worker IPC", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-components-"));
  await bootstrap(root);
  const manager = new PluginManager(new Logger(root), 5000, { UI: ["discord.interaction.reply"] });
  t.after(async () => {
    await manager.stop();
    await rm(root, { recursive: true, force: true });
  });
  await writeFile(
    join(root, "plugins", "UI.ts"),
    [
      "/**",
      " * @name UI",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.interaction.reply",
      " */",
      'import { PluginBase, Command, InteractionHandler, ActionRowBuilder, ButtonBuilder, ModalBuilder, TextInputBuilder, StringSelectMenuBuilder } from "@dison/sdk";',
      'class Menu extends Command { async execute(ctx) { await ctx.reply({ content: String(ctx.getOption("count")), components: [new ActionRowBuilder().add(new ButtonBuilder("edit", "Edit")), new ActionRowBuilder().add(new StringSelectMenuBuilder("choose").addOption("One", "1"))] }); } }',
      'class Edit extends InteractionHandler { async execute(ctx) { await ctx.showModal(new ModalBuilder("form", "Edit").addInput(new TextInputBuilder("value", "Value"))); } }',
      'class Form extends InteractionHandler { async execute(ctx) { await ctx.reply(ctx.getField("value")); } }',
      "class Choose extends InteractionHandler { async execute(ctx) { await ctx.reply(ctx.getValues()[0]); } }",
      'export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Menu("menu", "Menu", [{ name: "count", description: "Count", type: "integer", required: true }])); this.getInteractionManager().registerAll([new Edit("button", "edit", true), new Form("modal", "form"), new Choose("select", "choose")]); } }',
    ].join("\n"),
  );
  await manager.load(
    await new PluginLoader(join(root, "plugins")).discover(async (_, error) => {
      throw error;
    }),
  );
  await manager.enable();
  const base = { userId: "1", channelId: "2", guildId: null, args: [], values: [], fields: {} };
  const reply = await manager.dispatchInteraction({
    ...base,
    kind: "slash",
    name: "menu",
    options: { count: 7 },
  });
  assert.equal(reply[0].content, "7");
  assert.equal(reply[0].components[1].components[0].type, 3);
  let modal;
  await manager.dispatchInteraction(
    { ...base, kind: "button", name: "edit" },
    undefined,
    async (value) => {
      modal = value;
    },
  );
  assert.equal(modal.custom_id, "form");
  assert.deepEqual(
    await manager.dispatchInteraction({
      ...base,
      kind: "modal",
      name: "form",
      fields: { value: "hello" },
    }),
    ["hello"],
  );
  assert.deepEqual(
    await manager.dispatchInteraction({ ...base, kind: "select", name: "choose", values: ["1"] }),
    ["1"],
  );
  assert.equal(manager.getStates().get("UI"), "enabled");
});
