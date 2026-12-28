import { register } from "node:module";
import { pathToFileURL } from "node:url";

import {
  ActionContext,
  Message,
  MessageCreateEvent,
  PluginBase,
  runWithContext,
  createGatewayEvent,
} from "@dison/sdk";
import {
  ErrorCode,
  RequestTracker,
  parseEnvelope,
  parseGatewayEvent,
  parseActionSnapshot,
  validateHandshake,
} from "@dison/protocol";
import type { Envelope, Json } from "@dison/protocol";

import { describeError } from "./errors.js";

const entry = process.argv[2];
const generation = process.argv[3];

if (!entry || !generation || !process.send) {
  throw new Error("Invalid worker launch");
}

register("./sdk-loader.js", import.meta.url, {
  data: {
    sdkUrl: import.meta.resolve("@dison/sdk"),
    discordUrl: import.meta.resolve("discord.js"),
  },
});

function send(message: Envelope): void {
  if (!process.connected || !process.send) {
    throw new Error("Worker disconnected");
  }

  process.send(parseEnvelope(message));
}

const requests = new RequestTracker(send);
let plugin: PluginBase | undefined;
let state: "new" | "ready" | "loaded" | "enabled" | "disabled" = "new";
let busy = false;

process.on("disconnect", () => {
  requests.close();
  process.exit(0);
});

process.on("message", async (input: unknown) => {
  try {
    const request = parseEnvelope(input);

    if (!("method" in request)) {
      requests.receive(request);
      return;
    }

    if (!("id" in request) || busy) {
      process.exit(1);
    }

    busy = true;

    try {
      let result: Json = null;

      switch (request.method) {
        case "runtime.handshake":
          if (state !== "new") {
            throw new Error("Invalid state");
          }
          validateHandshake(request.params, generation);
          state = "ready";
          break;

        case "plugin.load": {
          if (state !== "ready") {
            throw new Error("Invalid state");
          }

          const module = await import(pathToFileURL(entry).href);
          const instance: unknown = new module.default();

          if (!(instance instanceof PluginBase)) {
            throw new Error("Plugin must extend PluginBase");
          }

          plugin = instance;
          plugin.bindRuntime((method, params) => requests.request(method, params));
          await plugin.invokeLifecycle("load");
          state = "loaded";
          break;
        }

        case "plugin.enable":
          if (state !== "loaded" || !plugin) {
            throw new Error("Invalid state");
          }
          await plugin.invokeLifecycle("enable");
          result = {
            listeners: plugin.getEventManager().hasListeners(),
            actions: plugin.getCommandManager().definitions(),
            events: plugin.getEventManager().getTypes(),
            services: plugin.getServiceManager().definitions(),
          };
          state = "enabled";
          break;

        case "plugin.disable":
          if (state !== "enabled" || !plugin) {
            throw new Error("Invalid state");
          }
          await plugin.invokeLifecycle("disable");
          state = "disabled";
          break;

        case "plugin.message": {
          if (state !== "enabled" || !plugin) {
            throw new Error("Invalid state");
          }

          const snapshot = request.params.message;
          const scope = request.params.scope;

          if (
            !snapshot ||
            typeof snapshot !== "object" ||
            Array.isArray(snapshot) ||
            typeof snapshot.id !== "string" ||
            typeof snapshot.channelId !== "string" ||
            typeof snapshot.content !== "string" ||
            typeof snapshot.authorId !== "string" ||
            typeof snapshot.authorBot !== "boolean" ||
            typeof scope !== "string"
          ) {
            throw new Error("Invalid message");
          }

          const message = new Message(
            {
              id: snapshot.id,
              channelId: snapshot.channelId,
              authorId: snapshot.authorId,
              authorBot: snapshot.authorBot,
              content: snapshot.content,
              guildId: typeof snapshot.guildId === "string" ? snapshot.guildId : null,
              authorUsername:
                typeof snapshot.authorUsername === "string" ? snapshot.authorUsername : undefined,
            },
            async (content) => {
              await requests.request("message.reply", { scope, content });
            },
          );

          const events = plugin.getEventManager();
          await runWithContext(
            (method, params) => requests.request(method, { ...params, scope }),
            () => events.dispatch(new MessageCreateEvent(message)),
          );
          break;
        }

        case "plugin.event": {
          if (state !== "enabled" || !plugin || typeof request.params.scope !== "string") {
            throw new Error("Invalid event state");
          }
          const scope = request.params.scope;
          const event = createGatewayEvent(parseGatewayEvent(request.params.event));
          const events = plugin.getEventManager();
          await runWithContext(
            (method, params) => requests.request(method, { ...params, scope }),
            () => events.dispatch(event),
          );
          break;
        }

        case "plugin.service": {
          const { name, method, input } = request.params;
          if (
            state !== "enabled" ||
            !plugin ||
            typeof name !== "string" ||
            typeof method !== "string" ||
            input === undefined ||
            Object.keys(request.params).length !== 3
          ) {
            throw new Error("Invalid service invocation");
          }
          result = await plugin.getServiceManager().invoke(name, method, input);
          break;
        }

        case "plugin.action": {
          if (state !== "enabled" || !plugin || typeof request.params.scope !== "string") {
            throw new Error("Invalid action state");
          }
          const scope = request.params.scope;
          const snapshot = parseActionSnapshot(request.params.action);
          const context = new ActionContext(
            snapshot,
            async (content) => {
              await requests.request(
                snapshot.kind === "message" ? "message.reply" : "interaction.reply",
                { scope, content },
              );
            },
            async (modal) => {
              await requests.request("interaction.modal", { scope, modal });
            },
            {
              defer: async () => {
                await requests.request("interaction.defer", { scope });
              },
              edit: async (content) => {
                await requests.request("interaction.edit", { scope, content });
              },
              followUp: async (content) => {
                await requests.request("interaction.followUp", { scope, content });
              },
            },
            async (choices) => {
              await requests.request("interaction.choices", { scope, choices });
            },
          );
          const actions = plugin.getCommandManager();
          await runWithContext(
            (method, params) => requests.request(method, { ...params, scope }),
            () => actions.dispatch(context),
          );
          break;
        }

        default:
          throw new Error("Unsupported method");
      }

      send({ jsonrpc: "2.0", id: request.id, result });
    } catch (error) {
      send({
        jsonrpc: "2.0",
        id: request.id,
        error: { code: ErrorCode.Internal, message: describeError(error) },
      });
    } finally {
      busy = false;
    }
  } catch {
    process.exit(1);
  }
});
