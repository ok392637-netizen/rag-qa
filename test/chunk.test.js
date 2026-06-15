import assert from "node:assert/strict";
import test from "node:test";
import { chunkText } from "../src/chunk.js";

test("returns no chunks for blank input", () => {
  assert.deepEqual(chunkText(" \r\n "), []);
});

test("keeps short text in one chunk", () => {
  assert.deepEqual(chunkText("short text", { size: 20, overlap: 5 }), [
    "short text",
  ]);
});

test("creates deterministic overlapping chunks", () => {
  const chunks = chunkText("abcdefghijklmnopqrstuvwxyz", {
    size: 10,
    overlap: 3,
  });

  assert.deepEqual(chunks, [
    "abcdefghij",
    "hijklmnopq",
    "opqrstuvwx",
    "vwxyz",
  ]);
  assert.equal(chunks[0].slice(-3), chunks[1].slice(0, 3));
  assert.equal(chunks[1].slice(-3), chunks[2].slice(0, 3));
});

test("rejects overlap greater than or equal to chunk size", () => {
  assert.throws(
    () => chunkText("text", { size: 10, overlap: 10 }),
    /overlap/,
  );
});
