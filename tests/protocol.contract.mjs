import { test } from "node:test";
import assert from "node:assert/strict";

import {
  parseEnvelope,
  RequestTracker,
  validateHandshake,
  authorizeMethod,
  ErrorCode,
} from "../packages/protocol/dist/index.js";

const reply = (id, result) => ({ jsonrpc: "2.0", id, result });

test("envelope validation", () => {
  assert.deepEqual(parseEnvelope(reply("1", null)), reply("1", null));

  const invalid = [
    null,
    {},
    { jsonrpc: "2.0", id: "1", result: null, error: {} },
    reply("1", Infinity),
    reply("1", new Array(2)),
    reply("1", Object.assign([1], { extra: true })),
    reply("1", Object.assign(new Array(1), { extra: true })),
    reply("1", "x".repeat(262144)),
  ];

  for (const value of invalid) {
    assert.throws(() => parseEnvelope(value));
  }
});

test("handshake and authorization", () => {
  validateHandshake({ version: 1, generation: "a" }, "a");

  assert.throws(() => validateHandshake({ version: 2, generation: "a" }, "a"), {
    code: ErrorCode.IncompatibleVersion,
  });

  assert.throws(() => authorizeMethod("send", new Map([["send", "message.send"]]), new Set()), {
    code: ErrorCode.PermissionDenied,
  });
});

test("response correlation and late reply", async () => {
  let sent;
  const tracker = new RequestTracker((value) => {
    sent = value;
  });

  const pending = tracker.request("ping", {});

  assert.equal(tracker.receive(reply(sent.id, "pong")), true);
  assert.equal(await pending, "pong");
  assert.equal(tracker.receive(reply(sent.id, "late")), false);
  assert.equal(tracker.size, 0);
});

test("timeout and bounded pending", async () => {
  const tracker = new RequestTracker(() => {}, 10, 1);
  const pending = tracker.request("ping", {});

  await assert.rejects(tracker.request("ping", {}), { code: ErrorCode.Overloaded });
  await assert.rejects(pending, { code: ErrorCode.Timeout });

  assert.equal(tracker.size, 0);
  assert.equal(tracker.receive(reply("1", null)), false);
});

test("close rejects pending and future requests", async () => {
  const tracker = new RequestTracker(() => {});
  const pending = tracker.request("ping", {});

  tracker.close();

  await assert.rejects(pending, { code: ErrorCode.Unavailable });
  await assert.rejects(tracker.request("ping", {}), { code: ErrorCode.Unavailable });
});

test("send failure clears pending", async () => {
  const tracker = new RequestTracker(() => {
    throw new Error("send failed");
  });

  await assert.rejects(tracker.request("ping", {}), /send failed/);
  assert.equal(tracker.size, 0);
});
