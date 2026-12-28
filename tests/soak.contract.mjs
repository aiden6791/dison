import assert from "node:assert/strict";
import { test } from "node:test";

import { waitForMetric } from "../scripts/soak-metric.mjs";

test("soak polling spaces reads while the previous worker metric still exists", async () => {
  const reads = [];
  const result = await waitForMetric(async () => {
    reads.push(performance.now());
    return { pid: reads.length === 3 ? 2 : 1 };
  }, 1);
  assert.equal(result.pid, 2);
  assert.ok(reads[1] - reads[0] >= 40);
  assert.ok(reads[2] - reads[1] >= 40);
});
