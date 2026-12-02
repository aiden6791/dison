import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtime = join(root, ".runtime");
const installLock = join(root, ".install-lock");
const coreLock = join(runtime, "runtime", "core.lock");
const windows = process.platform === "win32";

function run(command, args, { capture = false, shell = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    shell,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} failed (exit ${result.status ?? result.signal})`);
  }
  return result.stdout?.trim();
}

function install() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    console.log("DISON installer: build this checkout and initialize .runtime/");
    console.log("Usage: installer.sh or installer.cmd [--help]");
    return;
  }
  if (args.length !== 0) {
    throw new Error("Unknown installer arguments. Use --help.");
  }

  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major !== 22 || minor < 12) {
    throw new Error("Node.js 22.12 or newer within Node 22 is required (https://nodejs.org/).");
  }
  const metadata = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  if (metadata.name !== "dison-workspace" || !existsSync(join(root, "pnpm-lock.yaml"))) {
    throw new Error("Run the installer from a complete DISON source checkout.");
  }
  if (!/^pnpm@\d+\.\d+\.\d+$/.test(metadata.packageManager)) {
    throw new Error("Invalid workspace package manager pin.");
  }

  // No global installation and no interpolated user arguments in the Windows shell.
  const pnpm = (command, options = {}) =>
    run(
      "npm",
      ["exec", "--yes", "--package=" + metadata.packageManager, "--", "pnpm", ...command],
      {
        ...options,
        shell: windows,
      },
    );

  if (existsSync(coreLock)) {
    throw new Error(
      "Stop .runtime Core first; verify a stale runtime/core.lock before removing it.",
    );
  }
  try {
    mkdirSync(installLock);
  } catch (error) {
    if (error.code === "EEXIST") {
      throw new Error("Installer lock exists; verify no installer is running before removing it.");
    }
    throw error;
  }

  try {
    console.log("\nDISON — Discord Integration and Service Orchestration Network");
    console.log("NEWLINES\n");

    console.log("[1/4] Checking Node.js and package manager");
    const version = pnpm(["--version"], { capture: true });
    if (version !== metadata.packageManager.slice("pnpm@".length)) {
      throw new Error("Resolved pnpm version does not match the workspace pin.");
    }

    console.log("[2/4] Installing locked dependencies");
    pnpm(["install", "--frozen-lockfile"]);

    console.log("[3/4] Building Core, SDK, CLI and Protocol");
    pnpm([
      "--filter=@dison/protocol",
      "--filter=@dison/cli",
      "--filter=@dison/sdk",
      "--filter=@dison/core",
      "-r",
      "build",
    ]);

    if (existsSync(coreLock)) {
      throw new Error("Core lock appeared during installation. Stop Core before initializing.");
    }

    console.log("[4/4] Initializing runtime and checking CLI");
    const cli = join(root, "packages", "cli", "dist", "main.js");
    run(process.execPath, [cli, "--root", runtime, "init"]);
    run(process.execPath, [cli, "--root", runtime, "doctor"]);

    const launcher = windows ? "dison.cmd" : "./dison.sh";
    console.log("\nInstallation complete.");
    console.log("Runtime: " + runtime);
    console.log("Mock mode: " + launcher + " start --mock");
    console.log("Status:    " + launcher + " status");
    console.log("Stop:      " + launcher + " stop");
    console.log("Live mode: configure .runtime/.env and dison.yml, then start without --mock.");
  } finally {
    rmdirSync(installLock);
  }
}

try {
  install();
} catch (error) {
  console.error("Installation failed: " + error.message);
  process.exitCode = 1;
}
