import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const names = ["protocol", "cli", "sdk", "core"];

describe("workspace dependency boundaries", () => {
  it("has only backward workspace dependencies", () => {
    for (const [index, name] of names.entries()) {
      const manifest = JSON.parse(
        readFileSync(
          new URL(`../packages/${name}/package.json`, import.meta.url),
          "utf8",
        ),
      );

      expect(manifest.license).toBe("Apache-2.0");
      expect(manifest.name).toBe(`@dison/${name}`);

      for (const [dependency, version] of Object.entries(
        manifest.dependencies ?? {},
      )) {
        if (dependency.startsWith("@dison/")) {
          expect(names.slice(0, index)).toContain(dependency.slice(7));
          expect(version).toBe("workspace:*");
        } else {
          expect(String(version)).not.toMatch(/^workspace:/);
        }
      }
    }
  });
});
