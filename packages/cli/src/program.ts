import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { Command } from "commander";

import { control } from "./core/control.js";
import { resolveCore } from "./core/resolveCore.js";
import { startCore } from "./core/start.js";
import { buildPlugin } from "./plugin/build.js";
import { initPlugin } from "./plugin/init.js";
import { validatePlugin } from "./plugin/manifest.js";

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
    .command("validate")
    .argument("[directory]", "compiled plugin", ".")
    .description("Validate a compiled directory plugin")
    .action(async (directory: string) => {
      const manifest = await validatePlugin(resolve(root(), directory));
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

  return program;
}
