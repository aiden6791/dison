/**
 * @name Commands
 * @version 1.0.0
 * @api 1
 * @permission discord.message.reply
 * @permission discord.interaction.reply
 */
import { Command, PluginBase } from "@dison/sdk";
import type { ActionContext } from "@dison/sdk";

class Ping extends Command {
  public async execute(context: ActionContext): Promise<void> {
    await context.reply("Pong!");
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getCommandManager().register(new Ping("ping", "Test the DISON command path"));
  }
}
