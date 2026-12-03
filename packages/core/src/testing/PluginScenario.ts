import assert from "node:assert/strict";
import { lstat, mkdtemp, copyFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { z } from "zod";
import { parseActionSnapshot, parseGatewayEvent } from "@dison/protocol";
import type { ReplyPayload } from "@dison/protocol";

import { bootstrap } from "../bootstrap/bootstrap.js";
import { Logger } from "../logger/Logger.js";
import { PluginLoader } from "../plugin/PluginLoader.js";
import { PluginManager } from "../plugin/PluginManager.js";

const scenarioSchema = z
  .object({
    grants: z.record(z.string(), z.array(z.string()).max(12)).default({}),
    steps: z
      .array(
        z
          .object({
            kind: z.enum(["message", "interaction", "event", "autocomplete"]),
            input: z.unknown(),
            expected: z.array(z.unknown()).max(16).default([]),
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
const messageSchema = z
  .object({
    id: z.string(),
    channelId: z.string(),
    authorId: z.string(),
    content: z.string().max(2000),
    guildId: z.string().nullable().optional(),
  })
  .strict();

export async function runPluginScenario(plugin: string, input: unknown) {
  const scenario = scenarioSchema.parse(input);
  const info = await lstat(plugin);
  if (!info.isFile() || info.size > 32 * 1024 * 1024 || !/\.(ts|js|mjs|dison)$/.test(plugin)) {
    throw new Error("Expected a bounded DocBlock script or archive");
  }
  const root = await mkdtemp(join(tmpdir(), "dison-scenario-"));
  const manager = new PluginManager(new Logger(root), 5000, scenario.grants);
  try {
    await bootstrap(root);
    manager.setDataRoot(join(root, "plugin-data"));
    await copyFile(plugin, join(root, "plugins", basename(plugin)));
    const loader = new PluginLoader(join(root, "plugins"));
    const manifests = await loader.discover(async (_, error) => {
      throw error;
    });
    assert.equal(manifests.length, 1, "Exactly one plugin required");
    await manager.load(manifests);
    await manager.enable();
    const name = manifests[0]!.name;
    assert.equal(manager.getStates().get(name), "enabled");
    for (const step of scenario.steps) {
      let replies: unknown[];
      if (step.kind === "message") {
        replies = await manager.dispatchMessage(messageSchema.parse(step.input));
      } else if (step.kind === "autocomplete") {
        const output: unknown[] = [];
        await manager.dispatchAutocomplete(parseActionSnapshot(step.input), async (choices) => {
          output.push(...choices);
        });
        replies = output;
      } else if (step.kind === "interaction") {
        const output: unknown[] = [];
        let acknowledged = false;
        const respond = async (content: ReplyPayload): Promise<void> => {
          acknowledged = true;
          output.push(content);
        };
        await manager.dispatchInteraction(
          parseActionSnapshot(step.input),
          respond,
          async (modal) => {
            acknowledged = true;
            output.push({ modal });
          },
          {
            defer: async () => {},
            edit: respond,
            followUp: async (content) => {
              if (!acknowledged) {
                throw new Error("Initial response required");
              }
              output.push(content);
            },
          },
        );
        replies = output;
      } else {
        await manager.dispatchEvent(parseGatewayEvent(step.input));
        replies = [];
      }
      assert.deepEqual(replies, step.expected);
      assert.equal(manager.getStates().get(name), "enabled");
    }
    return { plugin: name, passed: scenario.steps.length, mockOnly: true };
  } finally {
    try {
      await manager.stop();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }
}
