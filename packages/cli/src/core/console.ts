import { open } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { control } from "./control.js";

export async function recentLogs(root: string, count = 30): Promise<string[]> {
  if (!Number.isSafeInteger(count) || count < 1 || count > 200) {
    throw new Error("Log count must be 1–200");
  }
  const file = await open(join(root, "logs", "core.log"), "r");
  try {
    const { size } = await file.stat();
    const length = Math.min(size, 262144);
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await file.read(buffer, 0, length, size - length);
    const lines = buffer.subarray(0, bytesRead).toString("utf8").split("\n");
    if (size > length) {
      lines.shift();
    }
    return lines
      .filter(Boolean)
      .slice(-count)
      .map((line) => {
        try {
          const entry = JSON.parse(line);
          return (
            String(entry.time) +
            " [" +
            String(entry.level).toUpperCase() +
            "] " +
            String(entry.message)
          ).replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");
        } catch {
          return "[Invalid log entry]";
        }
      });
  } finally {
    await file.close();
  }
}

interface PluginDetails {
  name: string;
  version: string;
  state: string;
}

export async function pluginInfo(root: string, name?: string): Promise<unknown> {
  const status = (await control(root, "status")) as { details: PluginDetails[] };
  if (name === undefined) {
    return status.details;
  }
  const plugin = status.details.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
  if (!plugin) {
    throw new Error("Unknown plugin");
  }
  return plugin;
}

const commands = [
  "help",
  "status",
  "plugin list",
  "plugin info",
  "plugin enable",
  "plugin disable",
  "plugin reload",
  "logs",
  "stop",
  "exit",
];

export async function runConsole(root: string): Promise<void> {
  await control(root, "status");
  const terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: process.stdin.isTTY === true,
    completer: (line: string) => [commands.filter((command) => command.startsWith(line)), line],
    prompt: "dison> ",
  });
  console.log("DISON — Runtime console / NEWLINES");
  console.log("Type help for commands. Exit disconnects the console.");
  terminal.prompt();
  try {
    for await (const line of terminal) {
      const [command, action, name, ...rest] = line.trim().split(/\s+/);
      try {
        if (command === "exit" && !action) {
          break;
        }
        if (command === "help" && !action) {
          console.log(commands.join("\n"));
        } else if (command === "status" && !action) {
          console.log(JSON.stringify(await control(root, "status"), null, 2));
        } else if (command === "stop" && !action) {
          await control(root, "stop");
          console.log("Shutdown requested.");
          break;
        } else if (command === "logs" && !name) {
          console.log((await recentLogs(root, action ? Number(action) : 30)).join("\n"));
        } else if (command === "plugin" && action === "list" && !name) {
          console.table(await pluginInfo(root));
        } else if (command === "plugin" && action === "info" && name && !rest.length) {
          console.log(JSON.stringify(await pluginInfo(root, name), null, 2));
        } else if (
          command === "plugin" &&
          (action === "enable" || action === "disable" || action === "reload") &&
          name &&
          !rest.length
        ) {
          console.log(JSON.stringify(await control(root, action, name), null, 2));
        } else if (line.trim()) {
          console.log("Unknown command. Type help.");
        }
      } catch (error) {
        console.error(error instanceof Error ? error.message : "Command failed");
      }
      terminal.prompt();
    }
  } finally {
    terminal.close();
  }
}
