import assert from "node:assert/strict";
import { test } from "node:test";

import { Config } from "../packages/sdk/dist/index.js";

test("validated config writes wait for asynchronous checks and snapshot input", async () => {
  const writes = [];
  const config = new Config(async (method, params) => {
    writes.push({ method, params });
    return null;
  });
  await assert.rejects(
    config.setValidated(
      {
        async parse() {
          throw new Error("invalid");
        },
      },
      { enabled: true },
    ),
    /invalid/,
  );
  assert.deepEqual(writes, []);

  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const values = { nested: { enabled: true } };
  const pending = config.setValidated(
    {
      async parse(input) {
        await gate;
        assert.equal(input.nested.enabled, true);
        input.nested.enabled = false;
        return input;
      },
    },
    values,
  );
  values.nested.enabled = false;
  assert.deepEqual(writes, []);
  release();
  assert.deepEqual(await pending, { nested: { enabled: false } });
  assert.deepEqual(writes, [
    {
      method: "plugin.data.replaceAll",
      params: { namespace: "config", value: { nested: { enabled: true } } },
    },
  ]);
});
