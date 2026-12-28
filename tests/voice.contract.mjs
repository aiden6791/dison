import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { Server, bootstrap } from "../packages/core/dist/index.js";
import { Bot } from "../packages/core/dist/discord/Bot.js";
import { VoicePlayer } from "../packages/core/dist/discord/VoicePlayer.js";

const sdk = new URL("../packages/sdk/dist/index.js", import.meta.url).href;
const guildId = "12345678901234567";
const channelId = "22345678901234567";

test("voice needs a grant and an approved channel, and ends with its plugin", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "dison-voice-"));
  const calls = [];
  t.mock.method(Bot.prototype, "connect", async () => {});
  t.mock.method(VoicePlayer.prototype, "play", async (...input) => {
    calls.push(input);
  });
  const stopped = t.mock.method(VoicePlayer.prototype, "stop", () => true);
  t.mock.method(VoicePlayer.prototype, "isPlaying", () => true);
  const server = new Server(root, [], "token");
  t.after(async () => {
    await server.stop();
    await rm(root, { recursive: true, force: true });
  });
  await bootstrap(root);
  let config = await readFile(join(root, "dison.yml"), "utf8");
  config += `pluginGrants:\n  Radio: [discord.voice.play, discord.interaction.reply]\n  Denied: [discord.interaction.reply]\nvoiceChannels:\n`;
  for (const name of ["Radio", "Denied"]) {
    config += `  ${name}: [{ guildId: "${guildId}", channelId: "${channelId}" }]\n`;
    const directory = join(root, "plugins", name);
    await mkdir(directory);
    await writeFile(
      join(directory, "plugin.yml"),
      `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: Main.mjs\npermissions: [discord.voice.play, discord.interaction.reply]\n`,
    );
    await writeFile(
      join(directory, "Main.mjs"),
      `import { Command, PluginBase } from ${JSON.stringify(sdk)};
      class Play extends Command {
        constructor(voice) {
          super(${JSON.stringify(name.toLowerCase())}, "play", [
            { name: "channel", description: "channel", type: "string", required: true },
            { name: "url", description: "url", type: "string", required: true },
          ]);
          this.voice = voice;
        }
        async execute(context) {
          try {
            await this.voice.play("${guildId}", context.getOption("channel"), context.getOption("url"));
            await context.reply("playing:" + (await this.voice.isPlaying()));
          } catch { await context.reply("rejected"); }
        }
      }
      export default class Main extends PluginBase {
        onEnable() { this.getCommandManager().register(new Play(this.getVoicePlayer())); }
      }`,
    );
  }
  await writeFile(join(root, "dison.yml"), config);
  await server.start();
  const run = async (name, channel, url) =>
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
        options: { channel, url },
      })
    )[0];
  const url = "https://example.com/live.m3u8";
  assert.equal(await run("radio", channelId, url), "playing:true");
  assert.deepEqual(calls, [["Radio", guildId, channelId, url]]);
  assert.equal(await run("radio", "32345678901234567", url), "rejected");
  assert.equal(await run("radio", channelId, "file:///etc/passwd"), "rejected");
  assert.equal(await run("radio", channelId, "http://example.com/a"), "rejected");
  assert.equal(await run("denied", channelId, url), "rejected");
  assert.equal(calls.length, 1);

  const before = stopped.mock.callCount();
  await server.managePlugin("disable", "Radio");
  assert.ok(stopped.mock.calls.slice(before).some((call) => call.arguments[0] === "Radio"));
});
