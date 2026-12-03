import { Command } from "commander";
import { resolve } from "node:path";

import { control } from "../core/control.js";
import { initPlugin } from "../plugin/init.js";
import { DevTools } from "./DevTools.js";
import { PluginWatcher } from "./PluginWatcher.js";
import { resolveCore } from "../core/resolveCore.js";
import { pathToFileURL } from "node:url";
import { readFile } from "node:fs/promises";

export function registerDevTools(program: Command, root: () => string): void {
  const tools = program.command("devtools").description("Local plugin development and diagnostics");

  tools
    .command("watch")
    .argument("<project>", "installed source directory")
    .description("Build and reload a local development plugin when its source changes")
    .action(async (project: string) => {
      const abort = new AbortController();
      const stop = (): void => abort.abort();
      process.once("SIGINT", stop);
      process.once("SIGTERM", stop);
      try {
        const watcher = new PluginWatcher(root(), resolve(root(), project));
        await watcher.run(abort.signal, console.log);
      } finally {
        process.off("SIGINT", stop);
        process.off("SIGTERM", stop);
      }
    });

  tools
    .command("test")
    .argument("<plugin>", "DocBlock script or archive")
    .argument("<scenario>", "JSON scenario")
    .description("Run a disposable worker-based mock test scenario")
    .action(async (plugin: string, scenario: string) => {
      const file = resolve(root(), scenario);
      const input = JSON.parse(await readFile(file, "utf8")) as unknown;
      const core = await import(pathToFileURL(resolveCore(root())).href);
      console.log(
        JSON.stringify(await core.runPluginScenario(resolve(root(), plugin), input), null, 2),
      );
    });

  tools
    .command("genplugin")
    .argument("<name>")
    .argument("[author]")
    .description("Generate a TypeScript plugin project")
    .action(async (name: string, author?: string) => {
      console.log(await initPlugin(root(), name, author));
    });

  tools
    .command("makeplugin")
    .argument("<project>", "source project or DocBlock script")
    .requiredOption("-o, --output <file>", "new .dison archive")
    .description("Build and package a plugin")
    .action(async (project: string, options: { output: string }) => {
      console.log(await DevTools.make(resolve(root(), project), resolve(root(), options.output)));
    });

  tools
    .command("extractplugin")
    .argument("<archive>")
    .argument("<directory>", "new extraction directory")
    .description("Extract a validated compiled plugin archive")
    .action(async (archive: string, directory: string) => {
      console.log(await DevTools.extract(resolve(root(), archive), resolve(root(), directory)));
    });

  tools
    .command("inspect")
    .argument("<archive>")
    .description("Inspect a verified archive without executing its contents")
    .action(async (archive: string) => {
      console.log(JSON.stringify(await DevTools.inspect(resolve(root(), archive)), null, 2));
    });

  tools
    .command("listperms")
    .argument("<plugin>")
    .description("List declared and active Core grants")
    .action(async (name: string) => {
      const dev = new DevTools(() => control(root(), "status"));
      console.log(JSON.stringify(await dev.permissions(name), null, 2));
    });

  tools
    .command("checkperm")
    .argument("<plugin>")
    .argument("<capability>")
    .description("Check an active Core capability; does not check Discord permissions")
    .action(async (name: string, capability: string) => {
      const dev = new DevTools(() => control(root(), "status"));
      console.log(JSON.stringify(await dev.checkPermission(name, capability), null, 2));
    });

  tools
    .command("handlers")
    .argument("[event]", "partial event name")
    .description("List active event subscriptions by plugin")
    .action(async (event?: string) => {
      const dev = new DevTools(() => control(root(), "status"));
      console.log(JSON.stringify(await dev.handlers(event), null, 2));
    });

  tools
    .command("handlersbyplugin")
    .argument("<plugin>")
    .description("List active event subscriptions for one plugin")
    .action(async (name: string) => {
      const dev = new DevTools(() => control(root(), "status"));
      console.log(JSON.stringify(await dev.handlers(undefined, name), null, 2));
    });
}
