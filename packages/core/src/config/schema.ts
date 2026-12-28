import { z } from "zod";

const gatewayIntent = z.enum([
  "Guilds",
  "GuildMembers",
  "GuildModeration",
  "GuildExpressions",
  "GuildIntegrations",
  "GuildWebhooks",
  "GuildInvites",
  "GuildVoiceStates",
  "GuildPresences",
  "GuildMessages",
  "GuildMessageReactions",
  "GuildMessageTyping",
  "DirectMessages",
  "DirectMessageReactions",
  "DirectMessageTyping",
  "MessageContent",
  "GuildScheduledEvents",
  "AutoModerationConfiguration",
  "AutoModerationExecution",
  "GuildMessagePolls",
  "DirectMessagePolls",
]);

const timeout = z.number().int().positive().max(300000);

export const configSchema = z
  .object({
    version: z.literal(1),
    startupTimeoutMs: timeout,
    shutdownTimeoutMs: timeout,
    requestTimeoutMs: timeout,
    maxRestarts: z.number().int().nonnegative().max(100),
    restartWindowMs: z.number().int().positive(),
    logRetentionDays: z.number().int().positive(),
    pluginGrants: z
      .record(
        z.string(),
        z
          .array(
            z.enum([
              "discord.message.reply",
              "discord.interaction.reply",
              "discord.resource.read",
              "discord.channel.send",
              "discord.background.send",
              "discord.message.read",
              "discord.message.manage",
              "discord.message.react",
              "discord.channel.manage",
              "discord.role.manage",
              "discord.member.manage",
              "discord.webhook.manage",
              "discord.voice.play",
            ]),
          )
          .max(13),
      )
      .default({}),
    backgroundChannels: z
      .record(
        z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/),
        z
          .array(
            z
              .object({
                guildId: z.string().regex(/^\d{17,20}$/),
                channelId: z.string().regex(/^\d{17,20}$/),
              })
              .strict(),
          )
          .max(32),
      )
      .default({}),
    voiceChannels: z
      .record(
        z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/),
        z
          .array(
            z
              .object({
                guildId: z.string().regex(/^\d{17,20}$/),
                channelId: z.string().regex(/^\d{17,20}$/),
              })
              .strict(),
          )
          .max(32),
      )
      .default({}),
    storage: z.enum(["sqlite", "postgresql"]).default("sqlite"),
    commandGuildId: z
      .string()
      .regex(/^\d{17,20}$/)
      .optional(),
    pluginFormats: z
      .object({
        directory: z.boolean().default(true),
        script: z.boolean().default(true),
        archive: z.boolean().default(true),
      })
      .strict()
      .default({ directory: true, script: true, archive: true }),
    intents: z.array(gatewayIntent).refine((intents) => new Set(intents).size === intents.length),
  })
  .strict();

export type CoreConfig = z.infer<typeof configSchema>;
