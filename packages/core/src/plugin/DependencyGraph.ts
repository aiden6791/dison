import type { PluginManifest } from "./PluginManifest.js";

interface Resolution {
  readonly ordered: PluginManifest[];
  readonly rejected: ReadonlyMap<string, string>;
}

export function resolveDependencies(manifests: readonly PluginManifest[]): Resolution {
  const entries = [...manifests].sort((a, b) => a.name.localeCompare(b.name, "en"));
  const byName = new Map(entries.map((manifest) => [manifest.name.toLowerCase(), manifest]));
  const rejected = new Map<string, string>();
  const required = new Map<string, string[]>();

  for (const [key, manifest] of byName) {
    const dependencies = (manifest.depend ?? []).map((name) => name.toLowerCase());
    required.set(key, dependencies);
    if (dependencies.some((name) => !byName.has(name))) {
      rejected.set(key, "Missing required dependency");
    }
  }

  const visited = new Set<string>();
  const stack: string[] = [];
  function visit(key: string): void {
    if (visited.has(key) || !byName.has(key)) {
      return;
    }
    const cycle = stack.indexOf(key);
    if (cycle >= 0) {
      for (const name of stack.slice(cycle)) {
        rejected.set(name, "Required dependency cycle");
      }
      return;
    }
    stack.push(key);
    for (const dependency of required.get(key) ?? []) {
      visit(dependency);
    }
    stack.pop();
    visited.add(key);
  }
  for (const key of byName.keys()) {
    visit(key);
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, dependencies] of required) {
      if (!rejected.has(key) && dependencies.some((name) => rejected.has(name))) {
        rejected.set(key, "Required dependency rejected");
        changed = true;
      }
    }
  }

  const edges = new Map<string, string[]>();
  for (const [key, dependencies] of required) {
    if (!rejected.has(key)) {
      edges.set(key, [...dependencies]);
    }
  }
  function reaches(from: string, target: string, seen = new Set<string>()): boolean {
    if (from === target) {
      return true;
    }
    if (seen.has(from)) {
      return false;
    }
    seen.add(from);
    return (edges.get(from) ?? []).some((next) => reaches(next, target, seen));
  }
  // Optional edges are added deterministically only when they do not create a cycle.
  for (const [key, manifest] of byName) {
    if (rejected.has(key)) {
      continue;
    }
    for (const optional of manifest.softdepend ?? []) {
      const name = optional.toLowerCase();
      if (edges.has(name) && !reaches(name, key)) {
        edges.get(key)?.push(name);
      }
    }
  }

  const ordered: PluginManifest[] = [];
  const emitted = new Set<string>();
  function emit(key: string): void {
    if (emitted.has(key) || !edges.has(key)) {
      return;
    }
    for (const dependency of edges.get(key) ?? []) {
      emit(dependency);
    }
    const manifest = byName.get(key);
    if (manifest) {
      ordered.push(manifest);
    }
    emitted.add(key);
  }
  for (const key of edges.keys()) {
    emit(key);
  }

  return {
    ordered,
    rejected: new Map([...rejected].map(([name, reason]) => [byName.get(name)!.name, reason])),
  };
}
