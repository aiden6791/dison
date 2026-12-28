import {
  ApplicationCommandOptionType,
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
} from "discord.js";
import type { Interaction, Message, AutocompleteInteraction } from "discord.js";

import { ErrorCode, RpcError } from "@dison/protocol";
import type {
  ActionSnapshot,
  GatewayEventSnapshot,
  CommandOption,
  AutocompleteChoice,
} from "@dison/protocol";

import type { Logger } from "../logger/Logger.js";
import type { PluginManager } from "../plugin/PluginManager.js";
import { describeError } from "../runtime/errors.js";
import { DiscordResourceGateway, replyOptions } from "./ResourceGateway.js";

function commandOptions(options: readonly CommandOption[] = []) {
  return options.map((option) => {
    const base = { name: option.name, description: option.description, required: option.required };
    switch (option.type) {
      case "string":
        return {
          ...base,
          type: ApplicationCommandOptionType.String as const,
          ...(option.autocomplete ? { autocomplete: true as const } : {}),
        };
      case "integer":
        return {
          ...base,
          type: ApplicationCommandOptionType.Integer as const,
          ...(option.autocomplete ? { autocomplete: true as const } : {}),
        };
      case "number":
        return {
          ...base,
          type: ApplicationCommandOptionType.Number as const,
          ...(option.autocomplete ? { autocomplete: true as const } : {}),
        };
      case "boolean":
        return { ...base, type: ApplicationCommandOptionType.Boolean as const };
      case "user":
        return { ...base, type: ApplicationCommandOptionType.User as const };
      case "channel":
        return { ...base, type: ApplicationCommandOptionType.Channel as const };
      case "role":
        return { ...base, type: ApplicationCommandOptionType.Role as const };
    }
  });
}

function connectionFailure(error: unknown, closeCode?: number): string {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  const text = describeError(error);
  if (code === "TokenInvalid" || closeCode === 4004) {
    return "Discord rejected this token; copy it again from the Developer Portal into .env";
  }
  if (code === "DisallowedIntents" || closeCode === 4014 || /disallowed intents/i.test(text)) {
    return "an intent in dison.yml is not allowed; enable it under Privileged Gateway Intents in the Developer Portal";
  }
  return text === "Gateway startup timeout"
    ? "Discord did not answer in time; check the network connection and try again"
    : "Discord connection failed; check the network connection and try again";
}

const notices = {
  en: {
    busy: "Too many commands are running. Try again in a few seconds.",
    failed: "This command failed. The bot operator can find the reason in logs/core.log.",
  },
  ko: {
    busy: "지금 처리 중인 명령이 많아요. 몇 초 뒤에 다시 시도하세요.",
    failed: "명령을 처리하지 못했어요. 봇 운영자가 logs/core.log에서 이유를 볼 수 있어요.",
  },
};

function notice(locale: string, kind: "busy" | "failed"): string {
  return notices[locale === "ko" ? "ko" : "en"][kind];
}

export class Bot {
  private readonly client: Client;
  private readonly queue: Message[] = [];
  private active = false;
  private closed = false;
  private processing = false;

  public constructor(
    private readonly token: string,
    intents: readonly string[],
    private plugins: PluginManager,
    private readonly logger: Logger,
    private readonly key = "",
  ) {
    this.client = new Client({
      intents: intents.map((intent) => {
        const value = GatewayIntentBits[intent as keyof typeof GatewayIntentBits];

        if (typeof value !== "number") {
          throw new Error("Unsupported gateway intent");
        }
        return value;
      }),
    });

    this.plugins.setResourceGateway(this.createGateway(), this.key);

    this.client.on(Events.MessageCreate, (message) => {
      if (!this.active || message.author.bot) {
        return;
      }

      if (this.queue.length >= 128) {
        void this.logger.write("warn", "Message queue capacity exceeded").catch(() => {});
        return;
      }

      this.queue.push(message);
      void this.drain();
    });

    this.client.on(Events.MessageDelete, (message) => {
      this.emitEvent({
        type: "messageDelete",
        id: message.id,
        channelId: message.channelId,
        guildId: message.guildId,
      });
    });
    this.client.on(Events.GuildMemberAdd, (member) => {
      this.emitEvent({
        type: "guildMemberAdd",
        guildId: member.guild.id,
        userId: member.id,
        username: member.user.username,
      });
    });
    this.client.on(Events.GuildMemberRemove, (member) => {
      this.emitEvent({
        type: "guildMemberRemove",
        guildId: member.guild.id,
        userId: member.id,
        username: member.user?.username ?? null,
      });
    });
    this.client.on(Events.GuildCreate, (guild) => {
      this.emitEvent({ type: "guildCreate", guildId: guild.id, name: guild.name });
    });
    this.client.on(Events.GuildDelete, (guild) => {
      this.emitEvent({ type: "guildDelete", guildId: guild.id, name: guild.name });
    });
    this.client.on(Events.GuildMemberUpdate, (_old, member) => {
      this.emitEvent({
        type: "guildMemberUpdate",
        guildId: member.guild.id,
        userId: member.id,
        displayName: member.displayName,
      });
    });
    this.client.on(Events.ChannelUpdate, (_old, channel) => {
      if ("guildId" in channel && typeof channel.name === "string") {
        this.emitEvent({
          type: "channelUpdate",
          guildId: channel.guildId,
          channelId: channel.id,
          name: channel.name,
        });
      }
    });
    this.client.on(Events.MessageReactionAdd, (reaction, user) => {
      const guildId = reaction.message.guildId;
      const emoji = reaction.emoji.id ?? reaction.emoji.name;
      if (guildId && emoji) {
        this.emitEvent({
          type: "messageReactionAdd",
          guildId,
          channelId: reaction.message.channelId,
          messageId: reaction.message.id,
          userId: user.id,
          emoji,
        });
      }
    });
    this.client.on(Events.MessageReactionRemove, (reaction, user) => {
      const guildId = reaction.message.guildId;
      const emoji = reaction.emoji.id ?? reaction.emoji.name;
      if (guildId && emoji) {
        this.emitEvent({
          type: "messageReactionRemove",
          guildId,
          channelId: reaction.message.channelId,
          messageId: reaction.message.id,
          userId: user.id,
          emoji,
        });
      }
    });
    this.client.on(Events.VoiceStateUpdate, (oldState, state) => {
      if (oldState.channelId !== state.channelId) {
        this.emitEvent({
          type: "voiceStateUpdate",
          guildId: state.guild.id,
          userId: state.id,
          oldChannelId: oldState.channelId,
          channelId: state.channelId,
        });
      }
    });

    this.client.on(Events.InteractionCreate, (interaction) => {
      void this.handleInteraction(interaction).catch((error: unknown) =>
        this.logger
          .write("error", "Discord interaction failed: " + describeError(error))
          .catch(() => {}),
      );
    });

    this.client.on(Events.Error, () => {
      void this.logger.write("error", "Discord client error").catch(() => {});
    });
  }

  private emitEvent(event: GatewayEventSnapshot): void {
    if (this.active) {
      void this.plugins
        .dispatchEvent(event, this.key)
        .catch(() =>
          this.logger.write("warn", "Discord event dispatch unavailable").catch(() => {}),
        );
    }
  }

  public async connect(timeout: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let closeCode: number | undefined;
    this.client.once(Events.ShardDisconnect, (event) => {
      closeCode = event.code;
    });

    try {
      await Promise.race([
        new Promise<void>((resolve, reject) => {
          this.client.once(Events.ClientReady, () => resolve());
          void this.client.login(this.token).catch(reject);
        }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Gateway startup timeout")), timeout);
        }),
      ]);
    } catch (error) {
      this.close();
      throw new Error(connectionFailure(error, closeCode));
    } finally {
      clearTimeout(timer);
    }
  }

  public activate(): void {
    this.active = true;
  }

  public suspend(): void {
    this.active = false;
    this.queue.length = 0;
  }

  private createGateway(): DiscordResourceGateway {
    return new DiscordResourceGateway(
      this.client,
      () => this.active,
      (message) => void this.logger.write("warn", message).catch(() => {}),
    );
  }

  public replacePlugins(plugins: PluginManager): void {
    this.plugins = plugins;
    plugins.setResourceGateway(this.createGateway(), this.key);
  }

  public async syncCommands(guildId?: string): Promise<void> {
    if (!guildId) {
      return;
    }
    if (!this.client.application) {
      throw new Error("Discord application not ready");
    }
    for (const command of this.plugins.getActionDefinitions(this.key)) {
      if (command.kind === "command") {
        await this.client.application.commands.create(
          {
            name: command.name,
            description: command.description,
            options: command.subcommands
              ? command.subcommands.map((sub) => ({
                  type: ApplicationCommandOptionType.Subcommand as const,
                  name: sub.name,
                  description: sub.description,
                  options: commandOptions(sub.options),
                }))
              : commandOptions(command.options),
          },
          guildId,
        );
      }
    }
  }

  private async handleAutocomplete(interaction: AutocompleteInteraction): Promise<void> {
    const focused = interaction.options.getFocused(true);
    const subcommand = interaction.options.getSubcommand(false);
    const snapshot: ActionSnapshot = {
      kind: "autocomplete",
      name: interaction.commandName,
      userId: interaction.user.id,
      channelId: interaction.channelId ?? "",
      guildId: interaction.guildId,
      args: [],
      values: [],
      fields: {},
      ...(subcommand ? { subcommand } : {}),
      focused: { name: focused.name, value: focused.value },
      options: Object.fromEntries(
        interaction.options.data
          .flatMap((option) => option.options ?? [option])
          .flatMap((option) =>
            typeof option.value === "string" ||
            typeof option.value === "number" ||
            typeof option.value === "boolean"
              ? [[option.name, option.value]]
              : [],
          ),
      ),
    };
    let submitted = false;
    const respond = async (choices: AutocompleteChoice[]): Promise<void> => {
      if (submitted || Date.now() - interaction.createdTimestamp >= 2800) {
        return;
      }
      submitted = true;
      await interaction.respond(choices);
    };
    const timer = setTimeout(
      () => {
        void respond([]).catch(() => {});
      },
      Math.max(0, 2200 - (Date.now() - interaction.createdTimestamp)),
    );
    try {
      await this.plugins.dispatchAutocomplete(snapshot, respond, this.key);
    } finally {
      clearTimeout(timer);
      await respond([]);
    }
  }

  private async handleInteraction(interaction: Interaction): Promise<void> {
    if (!this.active || interaction.user.bot) {
      return;
    }
    if (interaction.isAutocomplete()) {
      await this.handleAutocomplete(interaction);
      return;
    }
    const base = {
      userId: interaction.user.id,
      channelId: interaction.channelId ?? "",
      guildId: interaction.guildId,
      args: [],
      values: [],
      fields: {},
    };
    let action: ActionSnapshot;
    if (interaction.isChatInputCommand()) {
      const subcommand = interaction.options.getSubcommand(false);
      action = {
        ...base,
        kind: "slash",
        name: interaction.commandName,
        ...(subcommand ? { subcommand } : {}),
        options: Object.fromEntries(
          interaction.options.data
            .flatMap((option) => option.options ?? [option])
            .flatMap((option) =>
              typeof option.value === "string" ||
              typeof option.value === "number" ||
              typeof option.value === "boolean"
                ? [[option.name, option.value]]
                : [],
            ),
        ),
      };
    } else if (interaction.isButton()) {
      action = { ...base, kind: "button", name: interaction.customId };
    } else if (interaction.isStringSelectMenu()) {
      action = { ...base, kind: "select", name: interaction.customId, values: interaction.values };
    } else if (interaction.isModalSubmit()) {
      action = {
        ...base,
        kind: "modal",
        name: interaction.customId,
        fields: Object.fromEntries(
          Array.from(interaction.fields.fields.values()).flatMap((field) =>
            "value" in field && typeof field.value === "string"
              ? [[field.customId, field.value]]
              : [],
          ),
        ),
      };
    } else {
      return;
    }
    if (action.kind === "message" || action.kind === "autocomplete") {
      return;
    }
    const plugins = this.plugins;
    if (
      !plugins.hasAction(action.kind === "slash" ? "command" : action.kind, action.name, this.key)
    ) {
      return;
    }
    const modalMode = plugins.opensModal(
      action.kind === "slash" ? "command" : action.kind,
      action.name,
    );
    if (!modalMode) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    }
    let replied = false;
    const respond = async (content: string): Promise<void> => {
      if (interaction.deferred) {
        await interaction.editReply(content);
      } else if (!interaction.replied && Date.now() - interaction.createdTimestamp < 2800) {
        await interaction.reply({ content, flags: MessageFlags.Ephemeral });
      }
    };
    try {
      if (!this.active || plugins !== this.plugins) {
        throw new Error("Gateway suspended");
      }
      await plugins.dispatchInteraction(
        action,
        async (content) => {
          const options = replyOptions(content);
          if (replied) {
            await interaction.followUp({ ...options, flags: MessageFlags.Ephemeral });
          } else if (interaction.deferred) {
            await interaction.editReply(options);
            replied = true;
          } else {
            await interaction.reply({ ...options, flags: MessageFlags.Ephemeral });
            replied = true;
          }
        },
        async (modal) => {
          if (
            !modalMode ||
            replied ||
            interaction.deferred ||
            interaction.replied ||
            Date.now() - interaction.createdTimestamp >= 2800 ||
            !(
              interaction.isChatInputCommand() ||
              interaction.isButton() ||
              interaction.isStringSelectMenu()
            )
          ) {
            throw new Error("Modal acknowledgement unavailable");
          }
          await interaction.showModal(modal);
          replied = true;
        },
        {
          defer: async () => {
            if (modalMode || !interaction.deferred || replied) {
              throw new Error("Interaction defer unavailable");
            }
          },
          edit: async (content) => {
            if (modalMode || !interaction.deferred) {
              throw new Error("Interaction edit unavailable");
            }
            await interaction.editReply(replyOptions(content));
            replied = true;
          },
          followUp: async (content) => {
            if (modalMode || !replied) {
              throw new Error("Interaction initial response required");
            }
            await interaction.followUp({ ...replyOptions(content), flags: MessageFlags.Ephemeral });
          },
        },
        this.key,
      );
      if (!replied) {
        await respond(notice(interaction.locale, "failed"));
      }
    } catch (error) {
      const busy = error instanceof RpcError && error.code === ErrorCode.Overloaded;
      await this.logger
        .write("warn", `Interaction ${action.name} failed: ${describeError(error)}`)
        .catch(() => {});
      if (!replied) {
        await respond(notice(interaction.locale, busy ? "busy" : "failed"));
      }
    }
  }

  public close(): void {
    this.closed = true;
    this.active = false;
    this.queue.length = 0;
    this.client.destroy();
  }

  private async drain(): Promise<void> {
    if (this.processing) {
      return;
    }

    this.processing = true;

    try {
      while (this.active && this.queue.length > 0) {
        const message = this.queue.shift();
        if (!message) {
          break;
        }

        try {
          await this.plugins.dispatchMessage(
            {
              id: message.id,
              channelId: message.channelId,
              authorId: message.author.id,
              authorBot: message.author.bot,
              authorUsername: message.author.username,
              guildId: message.guildId,
              content: message.content,
            },
            async (content) => {
              if (this.closed) {
                throw new Error("Gateway stopping");
              }

              await message.reply(replyOptions(content));
            },
            this.key,
          );
        } catch {
          await this.logger.write("error", "Discord message dispatch failed").catch(() => {});
        }
      }
    } finally {
      this.processing = false;
    }
  }
}
