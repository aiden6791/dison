/**
 * @name ControlPanel
 * @version 1.0.0
 * @api 1
 * @author NEWLINES
 * @permission discord.interaction.reply
 * @permission discord.message.reply
 */
import {
  ActionRowBuilder,
  ButtonBuilder,
  Command,
  InteractionHandler,
  ModalBuilder,
  PluginBase,
  StringSelectMenuBuilder,
  TextInputBuilder,
} from "@dison/sdk";
import type { ActionContext } from "@dison/sdk";

class PanelCommand extends Command {
  public constructor() {
    super("panel", "Open the control panel");
  }

  public async execute(context: ActionContext): Promise<void> {
    if (context.getKind() === "message") {
      await context.reply("Use /panel to open the control panel.");
      return;
    }
    await context.defer();
    await context.editReply({
      content: "Choose an action.",
      components: [
        new ActionRowBuilder().add(new ButtonBuilder("panel:edit", "Edit")),
        new ActionRowBuilder().add(
          new StringSelectMenuBuilder("panel:theme")
            .addOption("Light", "light")
            .addOption("Dark", "dark"),
        ),
      ],
    });
  }
}

class EditHandler extends InteractionHandler {
  public constructor() {
    super("button", "panel:edit", true);
  }

  public async execute(context: ActionContext): Promise<void> {
    await context.showModal(
      new ModalBuilder("panel:form", "Edit settings").addInput(
        new TextInputBuilder("name", "Display name").setRange(1, 80),
      ),
    );
  }
}

class FormHandler extends InteractionHandler {
  public constructor(private readonly plugin: PluginBase) {
    super("modal", "panel:form");
  }

  public async execute(context: ActionContext): Promise<void> {
    const name = context.getField("name");
    if (!name) {
      await context.reply("Name is required.");
      return;
    }
    await this.plugin.getData().set("name", name);
    await context.reply("Saved.");
  }
}

class ThemeHandler extends InteractionHandler {
  public constructor(private readonly plugin: PluginBase) {
    super("select", "panel:theme");
  }

  public async execute(context: ActionContext): Promise<void> {
    const theme = context.getValues()[0];
    if (theme !== "light" && theme !== "dark") {
      await context.reply("Invalid theme.");
      return;
    }
    await this.plugin.getData().set("theme", theme);
    await context.defer();
    await context.editReply("Theme saved.");
    await context.followUp("The selection is stored in this plugin.");
  }
}

export default class Main extends PluginBase {
  protected async onEnable(): Promise<void> {
    this.getCommandManager().register(new PanelCommand());
    this.getInteractionManager().registerAll([
      new EditHandler(),
      new FormHandler(this),
      new ThemeHandler(this),
    ]);
    await this.getLogger().info("Control panel enabled");
  }
}
