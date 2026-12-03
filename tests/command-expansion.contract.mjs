import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { runPluginScenario } from "../packages/core/dist/index.js";
import {
  parseActionDefinition,
  parseAutocompleteChoices,
} from "../packages/protocol/dist/index.js";

test("subcommands, typed options and bounded autocomplete route through real workers", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-command-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "Lookup.ts");
  await writeFile(
    file,
    [
      "/**",
      " * @name Lookup",
      " * @version 1.0.0",
      " * @api 1",
      " * @permission discord.interaction.reply",
      " * @permission discord.message.reply",
      " */",
      'import { Command, PluginBase } from "@dison/sdk";',
      "class Lookup extends Command {",
      'constructor() { super("lookup", "Lookup", undefined, false, [{name:"item",description:"Item",options:[{name:"query",description:"Query",type:"string",required:true,autocomplete:true},{name:"price",description:"Price",type:"number",required:false}]}]); }',
      'async execute(ctx) { await ctx.reply(ctx.getSubcommand() + ":" + (ctx.getOption("price") ?? ctx.getArgs()[0])); }',
      'async autocomplete(ctx) { await ctx.respondChoices([{name:"Example",value:String(ctx.getFocusedOption().value)+"-result"}]); }',
      "}",
      "export default class Main extends PluginBase { onEnable() { this.getCommandManager().register(new Lookup()); } }",
    ].join("\n"),
  );
  const base = {
    name: "lookup",
    userId: "3",
    channelId: "2",
    guildId: null,
    args: [],
    values: [],
    fields: {},
    subcommand: "item",
  };
  const scenario = {
    grants: { Lookup: ["discord.interaction.reply", "discord.message.reply"] },
    steps: [
      {
        kind: "interaction",
        input: { ...base, kind: "slash", options: { query: "x", price: 1.5 } },
        expected: ["item:1.5"],
      },
      {
        kind: "autocomplete",
        input: { ...base, kind: "autocomplete", focused: { name: "query", value: "a" } },
        expected: [{ name: "Example", value: "a-result" }],
      },
      {
        kind: "message",
        input: { id: "1", channelId: "2", authorId: "3", content: "!lookup item prefix" },
        expected: ["item:prefix"],
      },
    ],
  };
  assert.deepEqual(await runPluginScenario(file, scenario), {
    plugin: "Lookup",
    passed: 3,
    mockOnly: true,
  });
  assert.throws(() =>
    parseActionDefinition({
      kind: "command",
      name: "test",
      description: "Test",
      options: [
        { name: "member", description: "Member", type: "user", required: true, autocomplete: true },
      ],
    }),
  );
  assert.throws(() => parseAutocompleteChoices([{ name: "Wrong", value: 1.5 }], "integer"));
  assert.throws(() =>
    parseAutocompleteChoices(Array(26).fill({ name: "x", value: "x" }), "string"),
  );
});
