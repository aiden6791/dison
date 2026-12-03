/**
 * @name Welcome
 * @version 1.0.0
 * @api 1
 * @author NEWLINES
 * @permission discord.background.send
 */
import { Event, EventType, Listener, PluginBase } from "@dison/sdk";
import type { GuildMemberAddEvent } from "@dison/sdk";

class WelcomeListener extends Listener {
  public constructor(private readonly plugin: PluginBase) {
    super();
  }

  @Event({ type: EventType.GuildMemberAdd })
  public async join(event: GuildMemberAddEvent): Promise<void> {
    const config = this.plugin.getConfig();
    const guildId = await config.get("guildId");
    const channelId = await config.get("channelId");
    const template = await config.get("message");
    if (
      guildId !== event.getGuildId() ||
      typeof channelId !== "string" ||
      !channelId ||
      typeof template !== "string"
    ) {
      return;
    }
    const name = event.getUsername() ?? event.getUserId();
    try {
      await this.plugin.getBackgroundMessenger().send(
        guildId,
        channelId,
        template.replaceAll("{name}", name).slice(0, 2000),
      );
    } catch {
      await this.plugin.getLogger().warn("Welcome delivery unavailable");
    }
  }
}

export default class Main extends PluginBase {
  protected async onEnable(): Promise<void> {
    await this.getConfig().setDefaults({
      guildId: "",
      channelId: "",
      message: "Welcome, {name}!",
    });
    this.getEventManager().registerListener(new WelcomeListener(this));
  }
}
