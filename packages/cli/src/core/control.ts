import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

const endpointSchema = z
  .object({
    port: z.number().int().min(1).max(65535),
    token: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export async function control(
  root: string,
  command: "status" | "stop" | "reload" | "enable" | "disable",
  name?: string,
): Promise<unknown> {
  let endpoint: z.infer<typeof endpointSchema>;

  try {
    endpoint = endpointSchema.parse(
      JSON.parse(await readFile(join(root, "runtime", "control.json"), "utf8")),
    );
  } catch {
    throw new Error("No valid Core control endpoint. Is DISON running?");
  }

  if (
    name !== undefined &&
    (!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(name) ||
      !["enable", "disable", "reload"].includes(command))
  ) {
    throw new Error("Invalid plugin management request");
  }
  if (name === undefined && (command === "enable" || command === "disable")) {
    throw new Error("Plugin name required");
  }
  const path = name === undefined ? command : `plugin/${command}/${name}`;
  const response = await fetch(`http://127.0.0.1:${endpoint.port}/${path}`, {
    method: command === "status" ? "GET" : "POST",
    headers: { Authorization: `Bearer ${endpoint.token}` },
    redirect: "error",
    signal: AbortSignal.timeout(command === "reload" || name !== undefined ? 600000 : 3000),
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => undefined)) as { error?: unknown } | undefined;
    throw new Error(
      typeof body?.error === "string"
        ? body.error
        : `Core rejected control request (${response.status})`,
    );
  }

  return response.json();
}
