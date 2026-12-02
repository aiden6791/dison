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
              "discord.message.read",
              "discord.message.manage",
              "discord.message.react",
              "discord.channel.manage",
              "discord.role.manage",
              "discord.member.manage",
              "discord.webhook.manage",
            ]),
          )
          .max(11),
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
