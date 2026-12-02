import { register } from "node:module";
import { pathToFileURL } from "node:url";

import type { MessageSnapshot } from "@dison/sdk";
import { PluginBase } from "@dison/sdk";
import { parseEnvelope, validateHandshake, ErrorCode } from "@dison/protocol";

const entry = process.argv[2];
const generation = process.argv[3];

if (!entry || !generation || !process.send) {
  throw new Error("Invalid worker launch");
}

register("./sdk-loader.js", import.meta.url, {
  data: { sdkUrl: import.meta.resolve("@dison/sdk") },
});

let plugin: PluginBase | undefined;
let state: "new" | "ready" | "loaded" | "enabled" | "disabled" = "new";
let busy = false;

process.on("disconnect", () => process.exit(0));

process.on("message", async (input: unknown) => {
  try {
    const request = parseEnvelope(input);

    if (!("method" in request) || !("id" in request) || busy) {
      process.exit(1);
    }

    busy = true;

    try {
      let result: string | null = null;

      switch (request.method) {
        case "runtime.handshake":
          if (state !== "new") throw new Error("Invalid state");
          validateHandshake(request.params, generation);
          state = "ready";
          break;

        case "plugin.load": {
          if (state !== "ready") throw new Error("Invalid state");

          const module = await import(pathToFileURL(entry).href);
          const instance: unknown = new module.default();

          if (!(instance instanceof PluginBase)) {
            throw new Error("Plugin must extend PluginBase");
          }

          plugin = instance;
          await plugin.invokeLifecycle("load");
          state = "loaded";
          break;
        }

        case "plugin.enable":
          if (state !== "loaded" || !plugin) throw new Error("Invalid state");
          await plugin.invokeLifecycle("enable");
          state = "enabled";
          break;

        case "plugin.disable":
          if (state !== "enabled" || !plugin) throw new Error("Invalid state");
          await plugin.invokeLifecycle("disable");
          state = "disabled";
          break;

        case "plugin.message": {
          if (state !== "enabled" || !plugin) {
            throw new Error("Invalid state");
          }

          const message = request.params.message;
          if (!message || typeof message !== "object" || Array.isArray(message) ||
              typeof message.id !== "string" || typeof message.channelId !== "string" ||
              typeof message.content !== "string" || typeof message.authorId !== "string") {
            throw new Error("Invalid message");
          }

          result = await plugin.dispatchMessage(message as unknown as MessageSnapshot);

          if (result !== null && (typeof result !== "string" || result.length > 2000)) {
            throw new Error("Invalid reply");
          }
          break;
        }

        default:
          throw new Error("Unsupported method");
      }

      process.send?.({ jsonrpc: "2.0", id: request.id, result });
    } catch {
      process.send?.({
        jsonrpc: "2.0",
        id: request.id,
        error: { code: ErrorCode.Internal, message: "Worker lifecycle failed" },
      });
    } finally {
      busy = false;
    }
  } catch {
    process.exit(1);
  }
});
