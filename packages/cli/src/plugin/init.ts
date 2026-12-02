import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function initPlugin(root: string, name: string, author?: string): Promise<string> {
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name)) {
    throw new Error("Invalid plugin name");
  }

  if (
    author !== undefined &&
    (!author.trim() || author.length > 256 || /[\u0000-\u001f]/.test(author))
  ) {
    throw new Error("Invalid author");
  }

  const directory = join(root, name);
  await mkdir(directory);
  await mkdir(join(directory, "src"));

  const { version } = JSON.parse(
    await readFile(new URL("../../package.json", import.meta.url), "utf8"),
  ) as { version: string };

  const authorLine = author === undefined ? "" : `author: ${JSON.stringify(author)}\n`;
  const files = {
    "plugin.yml": `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: dist/Main.mjs\n${authorLine}permissions:\n  - discord.message.reply\n`,
    "package.json":
      JSON.stringify(
        {
          name: name.toLowerCase(),
          version: "1.0.0",
          private: true,
          type: "module",
          scripts: { build: "dison build", validate: "dison validate" },
          dependencies: { "@dison/sdk": version },
          devDependencies: { "@dison/cli": version },
        },
        null,
        2,
      ) + "\n",
    "src/Main.ts": [
      'import { Event, EventType, Listener, PluginBase } from "@dison/sdk";',
      'import type { MessageCreateEvent } from "@dison/sdk";',
      "",
      "class MessageListener extends Listener {",
      "  @Event({ type: EventType.MessageCreate })",
      "  public async onMessage(event: MessageCreateEvent): Promise<void> {",
      "    const message = event.getMessage();",
      '    if (message.getContent() === "!ping") {',
      '      await message.reply("Pong!");',
      "    }",
      "  }",
      "}",
      "",
      "export default class Main extends PluginBase {",
      "  protected onEnable(): void {",
      "    this.getEventManager().registerListener(new MessageListener());",
      "  }",
      "}",
      "",
    ].join("\n"),
    "tsconfig.json":
      JSON.stringify(
        {
          compilerOptions: {
            target: "ES2022",
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            noEmit: true,
          },
          include: ["src/**/*.ts"],
        },
        null,
        2,
      ) + "\n",
    ".gitignore": "node_modules/\ndist/\n.env\n",
  };

  for (const [path, content] of Object.entries(files)) {
    await writeFile(join(directory, path), content, { flag: "wx" });
  }

  return directory;
}
