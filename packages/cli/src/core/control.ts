import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { z } from "zod";

const endpointSchema = z
  .object({
    port: z.number().int().min(1).max(65535),
    token: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();

export async function control(root: string, command: "status" | "stop"): Promise<unknown> {
  let endpoint: z.infer<typeof endpointSchema>;

  try {
    endpoint = endpointSchema.parse(
      JSON.parse(await readFile(join(root, "runtime", "control.json"), "utf8")),
    );
  } catch {
    throw new Error("No valid Core control endpoint. Is DISON running?");
  }

  const response = await fetch(`http://127.0.0.1:${endpoint.port}/${command}`, {
    method: command === "stop" ? "POST" : "GET",
    headers: { Authorization: `Bearer ${endpoint.token}` },
    redirect: "error",
    signal: AbortSignal.timeout(3000),
  });

  if (!response.ok) {
    throw new Error(`Core rejected control request (${response.status})`);
  }

  return response.json();
}
