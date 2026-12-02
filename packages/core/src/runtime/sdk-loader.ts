import type { ResolveHook } from "node:module";

let sdkUrl: string;
let discordUrl: string;

export function initialize(data: { sdkUrl: string; discordUrl: string }): void {
  sdkUrl = data.sdkUrl;
  discordUrl = data.discordUrl;
}

export const resolve: ResolveHook = (specifier, context, nextResolve) => {
  if (specifier === "@dison/sdk") {
    return { url: sdkUrl, shortCircuit: true };
  }
  if (specifier === "discord.js") {
    return { url: discordUrl, shortCircuit: true };
  }

  return nextResolve(specifier, context);
};
