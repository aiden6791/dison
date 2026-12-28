import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";

import {
  AudioPlayerStatus,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
} from "@discordjs/voice";
import type { VoiceConnection } from "@discordjs/voice";
import { ChannelType, PermissionFlagsBits } from "discord.js";
import type { Client } from "discord.js";
import { ErrorCode, RpcError } from "@dison/protocol";

interface Session {
  readonly plugin: string;
  readonly guildId: string;
  connection?: VoiceConnection;
  source?: ChildProcess;
}

/** Streams the audio of an HTTPS media URL into a voice channel through ffmpeg. */
export class VoicePlayer {
  private readonly sessions = new Map<string, Session>();

  public constructor(
    private readonly client: Client,
    private readonly active: () => boolean,
    private readonly warn: (message: string) => void,
  ) {}

  public isPlaying(plugin: string): boolean {
    return [...this.sessions.values()].some((session) => session.plugin === plugin);
  }

  /** Resolves once the bot is connected; playback continues until the source ends or stop(). */
  public async play(
    plugin: string,
    guildId: string,
    channelId: string,
    url: string,
  ): Promise<void> {
    const guild = this.client.guilds.cache.get(guildId);
    const channel = guild?.channels.cache.get(channelId);
    const bot = guild?.members.me;
    if (!this.active() || !this.client.isReady() || !guild) {
      throw new RpcError(ErrorCode.Unavailable, "Discord gateway unavailable");
    }
    if (
      channel?.type !== ChannelType.GuildVoice ||
      !bot ||
      !channel
        .permissionsFor(bot)
        .has([
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
        ])
    ) {
      throw new RpcError(
        ErrorCode.PermissionDenied,
        "DISON cannot play here; it needs View Channel, Connect and Speak in a voice channel",
      );
    }
    const previous = this.sessions.get(guildId);
    if (previous && previous.plugin !== plugin) {
      throw new RpcError(ErrorCode.Overloaded, "Voice in use by another plugin");
    }
    if (previous) {
      this.end(previous);
    }
    const session: Session = { plugin, guildId };
    this.sessions.set(guildId, session);
    try {
      const connection = joinVoiceChannel({
        guildId,
        channelId,
        group: this.client.user.id,
        adapterCreator: guild.voiceAdapterCreator,
        selfDeaf: true,
      });
      session.connection = connection;
      connection.on("error", () => this.fail(session, "voice connection error"));
      await entersState(connection, VoiceConnectionStatus.Ready, 4000);
      if (this.sessions.get(guildId) !== session) {
        throw new Error("Voice playback stopped");
      }
      connection.on(VoiceConnectionStatus.Disconnected, () => {
        // Moves and region changes reconnect by themselves; a kick does not.
        void Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5000),
        ]).catch(() => this.end(session));
      });
      this.stream(session, connection, url);
    } catch {
      this.end(session);
      throw new RpcError(ErrorCode.Unavailable, "Voice connection failed");
    }
  }

  public stop(plugin: string): boolean {
    const owned = [...this.sessions.values()].filter((session) => session.plugin === plugin);
    owned.forEach((session) => this.end(session));
    return owned.length > 0;
  }

  private stream(session: Session, connection: VoiceConnection, url: string): void {
    const source = spawn(
      process.env.DISON_FFMPEG || "ffmpeg",
      [
        ...["-nostdin", "-loglevel", "quiet", "-protocol_whitelist", "https,tls,tcp,crypto"],
        ...["-i", url, "-vn", "-af", "loudnorm=I=-18:TP=-2", "-ar", "48000", "-ac", "2"],
        ...["-c:a", "libopus", "-b:a", "64k", "-f", "ogg", "pipe:1"],
      ],
      { stdio: ["ignore", "pipe", "ignore"], env: { PATH: process.env.PATH } },
    );
    session.source = source;
    source.on("error", () => this.fail(session, "ffmpeg could not start"));
    source.on("exit", (code) => {
      if (code) {
        this.fail(session, "ffmpeg exited with code " + code);
      }
    });
    const player = createAudioPlayer({
      behaviors: {
        noSubscriber: NoSubscriberBehavior.Stop,
        // Live segments arrive in bursts: tolerate 30 seconds of silence (20 ms per frame).
        maxMissedFrames: 1500,
      },
    });
    player.on("error", () => this.fail(session, "audio stream error"));
    player.on(AudioPlayerStatus.Idle, () => this.end(session));
    connection.subscribe(player);
    player.play(createAudioResource(source.stdout, { inputType: StreamType.OggOpus }));
  }

  private fail(session: Session, reason: string): void {
    if (this.sessions.get(session.guildId) === session) {
      this.warn(`Voice playback for ${session.plugin} stopped: ${reason}`);
      this.end(session);
    }
  }

  private end(session: Session): void {
    if (this.sessions.get(session.guildId) !== session) {
      return;
    }
    this.sessions.delete(session.guildId);
    session.source?.kill("SIGKILL");
    if (session.connection && session.connection.state.status !== VoiceConnectionStatus.Destroyed) {
      session.connection.destroy();
    }
  }
}
