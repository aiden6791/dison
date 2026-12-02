import type { ResolveHook } from "node:module";

let sdkUrl: string;

export function initialize(data: { sdkUrl: string }): void {
  sdkUrl = data.sdkUrl;
}

export const resolve: ResolveHook = (specifier, context, nextResolve) => {
  if (specifier === "@dison/sdk") {
    return { url: sdkUrl, shortCircuit: true };
  }

  return nextResolve(specifier, context);
};
