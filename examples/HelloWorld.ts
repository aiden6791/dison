/**
 * @name HelloWorldScript
 * @version 1.0.0
 * @api 1
 * @permission discord.message.reply
 */
import { Event, EventType, Listener, PluginBase } from "@dison/sdk";
import type { MessageCreateEvent } from "@dison/sdk";

class PingListener extends Listener {
  @Event({ type: EventType.MessageCreate })
  public async onMessage(event: MessageCreateEvent): Promise<void> {
    if (event.getMessage().getContent() === "!ping") {
      await event.getMessage().reply("Pong!");
    }
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getEventManager().registerListener(new PingListener());
  }
}
