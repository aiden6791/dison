import { isSnowflake } from "@dison/protocol";
import type { Json, Params } from "@dison/protocol";

/** Plays audio in operator-approved voice channels. Requires discord.voice.play. */
export class VoicePlayer {
  public constructor(private readonly invoke: (method: string, params: Params) => Promise<Json>) {}

  /** Join and stream an HTTPS media URL. Resolves when connected, not when playback ends. */
  public async play(guildId: string, channelId: string, url: string): Promise<void> {
    if (!isSnowflake(guildId) || !isSnowflake(channelId)) {
      throw new Error("Invalid voice destination");
    }
    await this.invoke("plugin.voice.play", { guildId, channelId, url });
  }

  /** Leave the channel. Returns whether anything was playing. */
  public async stop(): Promise<boolean> {
    return (await this.invoke("plugin.voice.stop", {})) === true;
  }

  public async isPlaying(): Promise<boolean> {
    return (await this.invoke("plugin.voice.status", {})) === true;
  }
}
