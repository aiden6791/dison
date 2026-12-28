# SDK specification

DISON exposes object-oriented snapshots and capability-checked proxies. It never exposes the Discord client or token. The public surface remains pre-alpha. The following APIs are implemented; additional Discord operations must not be inferred from class names.

## Native discord.js interoperability

Import builders, constants and types directly from discord.js. The Core supplies version 14.28.1 at runtime; use the same version as a development dependency in a separate plugin project. Legacy DISON builders still work. Both are serialized and checked against the supported message/component DTO subset. Dison.getDiscord().channels.send(id, input) and messages.fetch(channelId, messageId) delegate to the Core client. Fetch requires discord.message.read and both actor and bot view/history permissions in the invocation guild. getResource(kind, id) uses the existing cached snapshot contract. No raw Client or unrestricted REST access.

## Plugin lifecycle

```ts
import { PluginBase } from "@dison/sdk";

export default class Main extends PluginBase {
  protected async onLoad(): Promise<void> {
    await this.getConfig().setDefault("language", "en");
  }

  protected async onEnable(): Promise<void> {
    await this.getLogger().info("Enabled");
  }

  protected async onDisable(): Promise<void> {
    await this.getData().set("stopped", true);
  }
}
```

Register listeners, actions and remote service providers during onEnable. The scheduler cancels and drains work before onDisable. All resources belong to the worker generation.

## Events

Use standard TypeScript decorators and Listener. EventType supports MessageCreate, MessageDelete, GuildMemberAdd, GuildMemberRemove, GuildCreate, GuildDelete and VoiceStateUpdate (channel transitions). Event priority orders handlers within a worker. Discord events cannot be canceled. Only MessageCreate has a replyable Message. Other events expose IDs and limited cached snapshots.

## Commands and interactions

Command(name, description, options?, opensModal?) registers a prefix and guild-scoped slash command. CommandOption has name, description, type (string/integer/boolean), required. Required options precede optional options. ActionContext exposes getArgs(), getOption(name), getValues(), getField(id), identity IDs and reply(). InteractionHandler(kind, customId, opensModal?) handles button, select or modal events.

Use ActionRowBuilder, ButtonBuilder, StringSelectMenuBuilder and MessageBuilder or reply({ content, components }). Register every custom ID in the same plugin. ModalBuilder and TextInputBuilder construct text-input modals; use ActionContext.showModal from a handler explicitly declared opensModal. It must acknowledge before Discord's initial response deadline. Modal submissions cannot open another modal.

## Discord resources

Dison.getGuild/getUser/getChannel/getMember/getRole(id) return snapshots or null. Calls require a live message/action/event scope and discord.resource.read. Guild-scoped cache lookup does not perform arbitrary REST fetches. TextChannel.sendMessage returns the message ID and requires discord.channel.send. User and Member getters may expose limited cached data. PermissionSet.has checks guild-level masks, not channel overrides. Scoped moderation and role changes are available through the adapter, subject to manifest and operator grants.

Message.reply and ActionContext.reply accept strings or validated MessageInput. EmbedBuilder supports title, description, color, fields, footer and timestamp. MessageBuilder assembles content, embeds and action rows. Mentions are suppressed.

## Plugin utilities

- getScheduler().schedule(task, delayMs, repeatMs?) returns TaskHandler; Task.run may be async. Repetition is fixed-delay and non-overlapping per handle. A failed run is logged, at most once a minute per task, and a repeating task runs again at its next interval. Local tasks have no Discord invocation scope.
- getConfig() and getData() provide async get/set/delete/setDefault of JSON values in separate bounded files. Missing keys return null. Config defaults never overwrite existing values.
- getLogger().info/warn/error routes messages through Core redaction and plugin-name prefixing.
- getServiceManager().register/get/unregister provides worker-local objects. provide(name, handler) exposes a JSON service on enable. call(plugin, name, method, input) is allowed from an active invocation for declared dependencies only; busy providers reject calls and nested remote calls are unavailable.

## Error and security model

RpcError and ErrorCode distinguish permission, transport, timeout and validation failures. Requests use the canonical SDK instance. Limits and known failure modes are detailed in ADRs 0019–0022. Process separation is not a security sandbox. Live Discord verification remains pending.

## SQL storage and management operations

See [Storage](STORAGE.md) for SqlStorage and nested JSON configuration. See [Discord management adapter](DISCORD-ADAPTER.md) for scoped messages, channels, roles, members and webhooks.

## Development batch additions

`getBackgroundMessenger().send(guildId, channelId, content)` uses a separate `discord.background.send` capability, explicit operator-owned `backgroundChannels` entries and bot channel permissions. This is not an actor-scoped mutation and never authorizes moderation or arbitrary resource access. One send per plugin per five seconds, one in-flight per plugin, sixteen global; no automatic retries. An already submitted Discord request cannot be recalled. The Core must be initialized and the Gateway active.

`ActionContext.defer()` acknowledges the automatic ephemeral defer for non-modal interactions; `editReply(content)` and `followUp(content)` use the original interaction scope and existing grant. Modal-opening handlers cannot use these operations. Follow-up needs an initial response. No late use after invocation expiry.

`getResources().readText(path)` reads a bundled UTF-8 resource up to 32 KiB from directory/archive plugins only. `saveDefault(path, key)` copies it into the plugin's existing JSON data store without overwriting a key. Arbitrary file paths and binary writes are unsupported.

Command definitions support one level of subcommands, string/integer/boolean/number/user/channel/role options, and bounded autocomplete for string/integer/number options. User, channel and role options expose IDs only. `Command.autocomplete(context)` uses `getFocusedOption()` and `respondChoices()` (at most 25 entries, one response). Autocomplete scopes cannot perform actor-scoped resource operations, send replies or open modals. Core attempts an empty response before the Discord deadline when processing is slow. Nested subcommand groups are not supported.

Reaction add/remove, member update and channel update expose minimal guild-scoped snapshots. They depend on the configured Discord intents and available gateway/cache data; no partial-event REST fetching is added. `getResources().saveResource(path, destination?)` copies a packaged asset of at most 8 MiB into the owning plugin's resource data directory, never overwriting existing files.

For an approved guild forum, background send creates one new forum post per call. Supply text whose first line is the title (up to 100 characters). The returned ID identifies the new post. Forums requiring an applied tag are unsupported.

## Voice playback

getVoicePlayer().play(guildId, channelId, url) joins a voice channel and streams the audio of an HTTPS media URL; stop() leaves and isPlaying() reports state. It requires the discord.voice.play grant, an entry under voiceChannels in dison.yml (same shape as backgroundChannels), the GuildVoiceStates intent, and ffmpeg with libopus on PATH (or DISON_FFMPEG in .env). Bots cannot stream video. Disabling, reloading or a crash of the plugin ends its playback.
