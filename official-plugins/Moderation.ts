/**
 * @name Moderation
 * @version 1.0.0
 * @api 1
 * @author NEWLINES
 * @permission discord.interaction.reply
 * @permission discord.message.reply
 * @permission discord.resource.read
 * @permission discord.member.manage
 */
import { Command, Dison, Permission, PluginBase } from "@dison/sdk";
import type { ActionContext } from "@dison/sdk";

class TimeoutCommand extends Command {
  public constructor() {
    super("timeout", "Timeout a guild member, or clear with zero seconds", [
      { name: "member", description: "Member to moderate", type: "user", required: true },
      { name: "seconds", description: "Duration in seconds", type: "integer", required: true },
    ]);
  }

  public async execute(context: ActionContext): Promise<void> {
    const memberId = context.getOption("member") ?? context.getArgs()[0];
    const rawDuration = context.getOption("seconds") ?? context.getArgs()[1];
    const seconds =
      typeof rawDuration === "number"
        ? rawDuration
        : typeof rawDuration === "string" && /^\d+$/.test(rawDuration)
          ? Number(rawDuration)
          : NaN;
    if (
      !context.getGuildId() ||
      typeof memberId !== "string" ||
      !/^\d{17,20}$/.test(memberId) ||
      !Number.isSafeInteger(seconds) ||
      seconds < 0 ||
      seconds > 2419200
    ) {
      await context.reply("Usage: timeout <member ID> <0–2419200 seconds>");
      return;
    }
    try {
      const actor = await Dison.getMember(context.getUserId());
      if (!actor?.getPermissions().has(Permission.ModerateMembers)) {
        await context.reply("Permission denied.");
        return;
      }
      await Dison.getDiscord().members.timeout(memberId, seconds === 0 ? null : seconds * 1000);
    } catch {
      await context.reply("Timeout denied or unavailable.");
      return;
    }
    await context.reply(seconds === 0 ? "Timeout cleared." : "Timeout applied.");
  }
}

export default class Main extends PluginBase {
  protected onEnable(): void {
    this.getCommandManager().register(new TimeoutCommand());
  }
}
