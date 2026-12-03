/**
 * @name Statistics
 * @version 1.0.0
 * @api 1
 * @author NEWLINES
 * @permission discord.interaction.reply
 * @permission discord.message.reply
 */
import { Command, Event, EventType, Listener, PluginBase, Task } from "@dison/sdk";
import type { ActionContext, MessageCreateEvent } from "@dison/sdk";

class Counter extends Listener {
  public constructor(private readonly plugin: PluginBase) {
    super();
  }

  @Event({ type: EventType.MessageCreate })
  public async count(event: MessageCreateEvent): Promise<void> {
    const guildId = event.getMessage().getGuildId();
    if (!guildId || !/^\d{17,20}$/.test(guildId)) {
      return;
    }
    const storage = this.plugin.getStorage();
    const key = "messages." + guildId;
    const count = await storage.setDefault(key, 0);
    if (typeof count !== "number" || !Number.isSafeInteger(count)) {
      await this.plugin.getLogger().warn("Invalid statistics counter");
      return;
    }
    await storage.transaction([
      { op: "expect", key, value: count },
      { op: "set", key, value: count + 1 },
    ]);
  }
}

class Heartbeat extends Task {
  public constructor(private readonly plugin: PluginBase) {
    super();
  }

  public async run(): Promise<void> {
    await this.plugin.getStorage().set("lastHeartbeat", Date.now());
  }
}

class StatsCommand extends Command {
  public constructor(private readonly plugin: PluginBase) {
    super("stats", "Show this guild's observed message count");
  }

  public async execute(context: ActionContext): Promise<void> {
    const guildId = context.getGuildId();
    if (!guildId) {
      await context.reply("Guild only.");
      return;
    }
    const count = await this.plugin.getStorage().get("messages." + guildId);
    await context.reply("Observed messages: " + (typeof count === "number" ? count : 0));
  }
}

export default class Main extends PluginBase {
  protected async onEnable(): Promise<void> {
    await this.getStorage().migrate(1, [{ op: "set", key: "schemaVersion", value: 1 }]);
    this.getEventManager().registerListener(new Counter(this));
    this.getCommandManager().register(new StatsCommand(this));
    this.getScheduler().schedule(new Heartbeat(this), 100, 60000);
  }
}
