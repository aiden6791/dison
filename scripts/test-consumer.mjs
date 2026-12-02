import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { access, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { setTimeout as delay } from "node:timers/promises";

const execute = promisify(execFile);
const manager = process.argv[2];
const repository = fileURLToPath(new URL("../", import.meta.url));
const names = ["protocol", "cli", "sdk", "core"];

assert.ok(manager === "npm" || manager === "pnpm", "Specify npm or pnpm");
assert.equal(process.platform, "linux", "Consumer harness currently targets Linux CI");

const temporary = await mkdtemp(join(tmpdir(), "dison-consumer-"));
const packs = join(temporary, "packs");
const registryPackages = new Map();
let origin;
let core;
let coreClosed;

const registry = createServer((request, response) => {
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405).end();
    return;
  }

  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  if (path.startsWith("/tarballs/")) {
    const entry = registryPackages.get(path.slice("/tarballs/".length));
    if (!entry) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": "application/octet-stream",
      "Content-Length": entry.tarball.length,
    });
    response.end(request.method === "HEAD" ? undefined : entry.tarball);
    return;
  }

  const name = path.slice(1);
  const entry = registryPackages.get(name);
  if (!entry) {
    response.writeHead(404).end();
    return;
  }

  const version = entry.manifest.version;
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end(
    JSON.stringify({
      name,
      "dist-tags": { latest: version },
      versions: {
        [version]: {
          ...entry.manifest,
          dist: {
            tarball: origin + "/tarballs/" + encodeURIComponent(name),
            integrity: "sha512-" + createHash("sha512").update(entry.tarball).digest("base64"),
            shasum: createHash("sha1").update(entry.tarball).digest("hex"),
          },
        },
      },
    }),
  );
});

function run(command, args, cwd = temporary) {
  return execute(command, args, { cwd, timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
}

function cliArgs(...args) {
  return manager === "npm"
    ? ["exec", "--offline", "--yes=false", "--", "dison", ...args]
    : ["exec", "dison", ...args];
}

async function cli(root, ...args) {
  await access(join(root, "node_modules", ".bin", "dison"));
  return run(manager, cliArgs(...args), root);
}

async function install(root) {
  await run(
    manager,
    manager === "npm"
      ? ["install", "--no-audit", "--no-fund"]
      : ["install", "--no-frozen-lockfile"],
    root,
  );
  await access(join(root, manager === "npm" ? "package-lock.json" : "pnpm-lock.yaml"));
}

async function configure(root) {
  await writeFile(
    join(root, ".npmrc"),
    [
      "registry=https://registry.npmjs.org/",
      "@dison:registry=" + origin + "/",
      "audit=false",
      "fund=false",
      "",
    ].join("\n"),
  );
}

async function waitForStatus(root) {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (core.exitCode !== null || core.signalCode !== null) {
      throw new Error("Core exited before readiness");
    }
    try {
      return JSON.parse((await cli(root, "status")).stdout);
    } catch {
      await delay(250);
    }
  }
  throw new Error("Core readiness timeout");
}

try {
  await mkdir(packs);
  for (const name of names) {
    await run("pnpm", ["pack", "--pack-destination", packs], join(repository, "packages", name));
  }

  const versions = new Map();
  for (const filename of await readdir(packs)) {
    assert.match(filename, /\.tgz$/);
    const file = join(packs, filename);
    const { stdout } = await run("tar", ["-xOf", file, "package/package.json"]);
    const manifest = JSON.parse(stdout);
    assert.ok(names.includes(manifest.name.replace("@dison/", "")));
    assert.ok(!registryPackages.has(manifest.name), "Duplicate packed package");
    const listing = (await run("tar", ["-tzf", file])).stdout;
    assert.match(listing, /package\/dist\/index\.js/);
    assert.match(listing, /package\/dist\/index\.d\.ts/);
    if (manifest.name === "@dison/cli") {
      assert.equal(manifest.bin.dison, "./dist/main.js");
      assert.match(listing, /package\/dist\/main\.js/);
    } else {
      assert.equal(manifest.bin, undefined, "CLI must have one bin owner");
    }
    for (const dependency of Object.values(manifest.dependencies ?? {})) {
      assert.ok(
        !/^(workspace:|link:|file:)/.test(dependency),
        "Local dependency leaked into tarball",
      );
    }
    registryPackages.set(manifest.name, { manifest, tarball: await readFile(file) });
    versions.set(manifest.name, manifest.version);
  }
  assert.equal(registryPackages.size, names.length);
  assert.equal(new Set(versions.values()).size, 1, "Pre-alpha packages use lockstep versions");
  const version = versions.get("@dison/core");

  await new Promise((resolve, reject) => {
    registry.once("error", reject);
    registry.listen(0, "127.0.0.1", resolve);
  });
  origin = "http://127.0.0.1:" + registry.address().port;

  // The local registry serves the exact packed bytes, never workspace links.
  const server = join(temporary, "server");
  const developer = join(temporary, "developer");
  await mkdir(server);
  await mkdir(developer);
  await configure(server);
  await writeFile(
    join(server, "package.json"),
    JSON.stringify({
      name: "dison-server-test",
      private: true,
      dependencies: { "@dison/core": version, "@dison/cli": version },
    }),
  );
  await install(server);
  assert.equal((await cli(server, "version")).stdout.trim(), version);
  await cli(server, "init");

  await cli(server, "--root", developer, "init", "Example");
  const project = join(developer, "Example");
  await configure(project);
  await install(project);
  assert.equal((await cli(project, "version")).stdout.trim(), version);
  await cli(project, "build");
  await cli(project, "validate");

  const plugin = join(server, "plugins", "Example");
  await mkdir(plugin);
  await cp(join(project, "dist"), join(plugin, "dist"), { recursive: true });
  await cp(join(project, "plugin.yml"), join(plugin, "plugin.yml"));

  await writeFile(
    join(server, "plugins", "Single.ts"),
    [
      "/**",
      " * @name Single",
      " * @version 1.0.0",
      " * @api 1",
      " */",
      'import { PluginBase } from "@dison/sdk";',
      'import { EmbedBuilder } from "discord.js";',
      'export default class Main extends PluginBase { protected onEnable(): void { new EmbedBuilder().setTitle("Native").toJSON(); } }',
      "",
    ].join("\n"),
  );

  const archiveProject = join(developer, "ArchiveExample");
  await mkdir(archiveProject);
  await cp(join(project, "dist"), join(archiveProject, "dist"), { recursive: true });
  const archiveManifest = (await readFile(join(project, "plugin.yml"), "utf8")).replace(
    "name: Example",
    "name: ArchiveExample",
  );
  await writeFile(join(archiveProject, "plugin.yml"), archiveManifest);
  const archive = join(server, "plugins", "ArchiveExample.dison");
  await cli(project, "pack", archiveProject, "--output", archive);
  assert.match((await cli(project, "validate", archive)).stdout, /valid archive/);

  core = spawn(manager, cliArgs("start", "--mock"), {
    cwd: server,
    stdio: "inherit",
    detached: true,
  });
  coreClosed = new Promise((resolve, reject) => {
    core.once("error", reject);
    core.once("close", resolve);
  });

  const status = await waitForStatus(server);
  assert.equal(status.state, "initialized");
  assert.equal(status.plugins.Example, "enabled");
  assert.equal(status.plugins.Single, "enabled");
  assert.equal(status.plugins.ArchiveExample, "enabled");
  assert.equal(JSON.parse((await cli(server, "plugin", "list")).stdout).Example, "enabled");
  assert.equal(
    JSON.parse((await cli(server, "plugin", "reload")).stdout).plugins.ArchiveExample,
    "enabled",
  );
  await cli(server, "stop");
  const exitCode = await Promise.race([coreClosed, delay(15000, null, { ref: false })]);
  assert.equal(exitCode, 0);
  await assert.rejects(access(join(server, "runtime", "core.lock")));
  await assert.rejects(access(join(server, "runtime", "control.json")));
  console.log(`${manager}: packed Core, SDK, CLI and plugin startup/shutdown passed`);
} finally {
  if (core?.pid && core.exitCode === null && core.signalCode === null) {
    try {
      process.kill(-core.pid, "SIGKILL");
    } catch (error) {
      if (error.code !== "ESRCH") {
        throw error;
      }
    }
    await coreClosed.catch(() => {});
  }
  if (registry.listening) {
    registry.closeAllConnections();
    await new Promise((resolve) => registry.close(resolve));
  }
  await rm(temporary, { recursive: true, force: true });
}
