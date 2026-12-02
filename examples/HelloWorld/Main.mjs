import { Event, EventType, Listener, PluginBase } from "@dison/sdk";

class MessageListener extends Listener {
  async onMessage(event) {
    const message = event.getMessage();
    if (message.getContent() === "!ping") {
      await message.reply("Pong!");
    }
  }
}

// JavaScript equivalent of the TypeScript method decorator.
Event({ type: EventType.MessageCreate })(
  MessageListener.prototype.onMessage,
  { static: false, private: false },
);

export default class Main extends PluginBase {
  onEnable() {
    this.getEventManager().registerListener(new MessageListener());
  }
}
