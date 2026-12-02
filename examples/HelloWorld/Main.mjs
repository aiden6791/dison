import { PluginBase } from "@dison/sdk";

export default class Main extends PluginBase {
  onMessage(message) {
    return message.content === "!ping" ? "Pong!" : null;
  }
}
