# SDK specification

Public classes: PluginBase, Dison, Server, Bot, Listener, Command, Task, Guild, GuildMember, User, Channel, TextChannel, VoiceChannel, Message, Role, Interaction, Permission, EmbedBuilder. Implement only supported operations; do not export stubs. SDK objects are snapshots/proxies, not discord.js objects. Synchronous getters read snapshots; network operations return promises. Context is worker-local; no direct token/client access.

```ts
export default class Main extends PluginBase {
  protected onLoad(): void {
    this.saveDefaultConfig();
  }
  protected onEnable(): void {
    this.getEventManager().registerListener(new MessageListener(this));
    this.getCommandManager().registerAll([new PingCommand(this)]);
  }
  protected onDisable(): void {}
}
```

Lifecycle hooks accept void | Promise<void>; internal runtime invokes them once per generation. Standard TS decorators (no reflect-metadata). Explicit registration; validate duplicates atomically. Event priority controls dispatch order, not completion across workers. Discord events already received cannot be cancelled. Dison facade exposes context-bound managers and async getGuild/getUser/getChannel. Missing resources return null; permission, timeout and transport failures use typed errors. Exact signatures beyond examples must be reviewed before public release. SDK must resolve to one canonical runtime instance per worker.
