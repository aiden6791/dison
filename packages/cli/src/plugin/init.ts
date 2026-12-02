import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export async function initPlugin(root: string, name: string): Promise<string> {
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name)) {
    throw new Error("Invalid plugin name");
  }

  const directory = join(root, name);
  await mkdir(directory);
  await mkdir(join(directory, "src"));

  const files = {
    "plugin.yml": `name: ${name}\nversion: 1.0.0\napi: "1"\nmain: dist/Main.mjs\n`,
    "package.json": JSON.stringify({
      name: name.toLowerCase(),
      version: "1.0.0",
      private: true,
      type: "module",
      scripts: { build: "dison build", validate: "dison validate" },
      dependencies: { "@dison/sdk": "0.1.0" },
    }, null, 2) + "\n",
    "src/Main.ts": [
      'import { PluginBase } from "@dison/sdk";',
      'import type { MessageSnapshot } from "@dison/sdk";',
      "",
      "export default class Main extends PluginBase {",
      "  protected onMessage(message: MessageSnapshot): string | null {",
      '    return message.content === "!ping" ? "Pong!" : null;',
      "  }",
      "}",
      "",
    ].join("\n"),
    "tsconfig.json": JSON.stringify({
      compilerOptions: { target: "ES2022", module: "NodeNext", moduleResolution: "NodeNext", strict: true, noEmit: true },
      include: ["src/**/*.ts"],
    }, null, 2) + "\n",
    ".gitignore": "node_modules/\ndist/\n.env\n",
  };

  for (const [path, content] of Object.entries(files)) {
    await writeFile(join(directory, path), content, { flag: "wx" });
  }

  return directory;
}
