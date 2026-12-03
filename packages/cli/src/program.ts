import { lstat, readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { Command } from "commander";

import { pluginInfo, recentLogs, runConsole } from "./core/console.js";
import { control } from "./core/control.js";
import { resolveCore } from "./core/resolveCore.js";
import { startCore } from "./core/start.js";
import { packPlugin, readArchive } from "./plugin/archive.js";
import { buildPlugin } from "./plugin/build.js";
import { initPlugin } from "./plugin/init.js";
import { validatePlugin } from "./plugin/manifest.js";
import { compileScript, isScriptFile } from "./plugin/script.js";
import { registerDevTools } from "./devtools/commands.js";
import { PluginRepository } from "./repository/PluginRepository.js";

export function createProgram(): Command {
  const program = new Command();
  program.name("dison").description("DISON runtime and plugin development CLI");
  program.option("--root <directory>", "operating directory", process.cwd());

  const root = (): string => resolve(program.opts<{ root: string }>().root);
  const version = async (): Promise<string> => {
    const metadata = JSON.parse(
      await readFile(new URL("../package.json", import.meta.url), "utf8"),
    );
    return String(metadata.version);
  };

  program
    .command("version")
    .description("Show CLI version")
    .action(async () => {
      console.log(await version());
    });

  program
    .command("init")
    .argument("[name]", "plugin name; omit to initialize Core")
    .description("Initialize an operating directory or plugin project")
    .action(async (name?: string) => {
      if (name) {
        console.log(await initPlugin(root(), name));
        return;
      }

      const core = await import(pathToFileURL(resolveCore(root())).href);
      await core.bootstrap(root());
      console.log(`Initialized ${root()}`);
    });

  program
    .command("start")
    .option("--mock", "run without Discord")
    .description("Start Core in the foreground")
    .action(async (options: { mock?: boolean }) => {
      await startCore(root(), options.mock === true);
    });

  program
    .command("status")
    .description("Query running Core")
    .action(async () => {
      console.log(JSON.stringify(await control(root(), "status"), null, 2));
    });

  program
    .command("stop")
    .description("Request graceful Core shutdown")
    .action(async () => {
      await control(root(), "stop");
      console.log("Shutdown requested.");
    });

  program
    .command("doctor")
    .description("Check runtime prerequisites")
    .action(async () => {
      console.log(`Node: ${process.version}`);
      console.log(`CLI: ${await version()}`);
      if (Number(process.versions.node.split(".")[0]) !== 22) {
        throw new Error("Node 22 is required");
      }
      console.log(`Core: ${resolveCore(root())}`);
    });

  program
    .command("build")
    .argument("[directory]", "plugin project", ".")
    .description("Bundle src/Main.ts into the manifest entry point")
    .action(async (directory: string) => {
      console.log(await buildPlugin(resolve(root(), directory)));
    });

  program
    .command("pack")
    .argument("[directory]", "compiled plugin project", ".")
    .option("-o, --output <file>", "archive output")
    .description("Pack a compiled directory into a .dison archive")
    .action(async (directory: string, options: { output?: string }) => {
      console.log(
        await packPlugin(
          resolve(root(), directory),
          options.output ? resolve(root(), options.output) : undefined,
        ),
      );
    });

  program
    .command("validate")
    .argument("[directory]", "compiled plugin", ".")
    .description("Validate a directory, archive or script plugin")
    .action(async (directory: string) => {
      const path = resolve(root(), directory);
      if ((await lstat(path)).isFile() && isScriptFile(path)) {
        const { manifest } = await compileScript(path);
        console.log(`${manifest.name} ${manifest.version}: valid script`);
        return;
      }

      if (extname(path) === ".dison") {
        const { manifest } = await readArchive(path);
        console.log(`${manifest.name} ${manifest.version}: valid archive`);
        return;
      }

      const manifest = await validatePlugin(path);
      console.log(`${manifest.name} ${manifest.version}: valid directory manifest`);
    });

  const plugin = program.command("plugin").description("Manage runtime plugins");

  plugin
    .command("list")
    .description("List live plugin states")
    .action(async () => {
      const status = (await control(root(), "status")) as { plugins: Record<string, string> };
      console.log(JSON.stringify(status.plugins, null, 2));
    });

  plugin
    .command("reload")
    .argument("[name]", "omit to reload the complete set")
    .description("Reload one plugin or the complete set without restarting the Gateway")
    .action(async (name?: string) => {
      console.log(JSON.stringify(await control(root(), "reload", name), null, 2));
    });

  for (const operation of ["enable", "disable"] as const) {
    plugin
      .command(operation)
      .argument("<name>")
      .description(operation + " a live plugin")
      .action(async (name: string) => {
        console.log(JSON.stringify(await control(root(), operation, name), null, 2));
      });
  }

  plugin
    .command("info")
    .argument("<name>")
    .description("Inspect live plugin metadata")
    .action(async (name: string) => {
      console.log(JSON.stringify(await pluginInfo(root(), name), null, 2));
    });

  for (const operation of ["install", "update", "rollback", "uninstall", "backups"] as const) {
    const command = plugin
      .command(operation)
      .argument(operation === "install" || operation === "update" ? "<archive>" : "<name>")
      .description(operation + " a managed archive (Core must be stopped)");
    if (operation === "rollback") {
      command.argument("<digest>");
    }
    command.action(async (argument: string, digest?: string) => {
      const core = await import(pathToFileURL(resolveCore(root())).href);
      const input =
        operation === "install" || operation === "update" ? resolve(root(), argument) : argument;
      console.log(
        JSON.stringify(
          await core.managePackage(
            root(),
            operation,
            input,
            operation === "rollback" ? digest : undefined,
          ),
          null,
          2,
        ),
      );
    });
  }

  program
    .command("console")
    .description("Connect an interactive console to running Core")
    .action(async () => runConsole(root()));

  program
    .command("logs")
    .argument("[count]", "recent lines", "30")
    .description("Read recent Core logs")
    .action(async (count: string) => {
      console.log((await recentLogs(root(), Number(count))).join("\n"));
    });

  const repository = program
    .command("repository")
    .description("Search and download pinned plugin versions");
  repository
    .command("search")
    .argument("<catalog>")
    .argument("[query]")
    .action(async (catalog: string, query?: string) => {
      const source = await PluginRepository.open(resolve(root(), catalog));
      console.log(JSON.stringify(source.search(query), null, 2));
    });
  repository
    .command("download")
    .argument("<catalog>")
    .argument("<name>")
    .argument("<version>")
    .requiredOption("-o, --output <file>")
    .action(async (catalog: string, name: string, version: string, options: { output: string }) => {
      const source = await PluginRepository.open(resolve(root(), catalog));
      console.log(await source.download(name, version, resolve(root(), options.output)));
    });

  registerDevTools(program, root);
  return program;
}
