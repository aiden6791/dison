import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const names = ["protocol", "cli", "sdk", "core"];

test("workspace dependency boundaries allow only backward dependencies", () => {
  for (const [index, name] of names.entries()) {
    const manifest = JSON.parse(
      readFileSync(new URL(`../packages/${name}/package.json`, import.meta.url), "utf8"),
    );
    assert.equal(manifest.license, "Apache-2.0");
    assert.equal(manifest.name, `@dison/${name}`);
    for (const [dependency, version] of Object.entries(manifest.dependencies ?? {})) {
      if (dependency.startsWith("@dison/")) {
        assert.ok(names.slice(0, index).includes(dependency.slice(7)));
        assert.equal(version, "workspace:*");
      } else {
        assert.doesNotMatch(String(version), /^workspace:/);
      }
    }
  }
});
