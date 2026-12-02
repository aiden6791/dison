/**
 * @name NativeDiscord
 * @version 1.0.0
 * @api 1
 * @permission discord.interaction.reply
 */
import { EmbedBuilder } from "discord.js";
import { Command, PluginBase } from "@dison/sdk";
import type { ActionContext } from "@dison/sdk";

class Info extends Command {
  public constructor() {
    super("native", "Native discord.js builder example");
  }

  public async execute(context: ActionContext): Promise<void> {
    await context.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("DISON")
          .setDescription("Built with discord.js")
          .setColor(0x3c685d),
      ],
    });
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getCommandManager().register(new Info());
  }
}
