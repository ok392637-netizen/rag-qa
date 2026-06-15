import assert from "node:assert/strict";
import test from "node:test";
import { cosineSimilarity, topK } from "../src/retrieve.js";

test("cosine similarity handles aligned and orthogonal vectors", () => {
  assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1);
});

test("cosine similarity returns zero for a zero vector", () => {
  assert.equal(cosineSimilarity([0, 0], [1, 2]), 0);
});

test("topK sorts by descending cosine similarity", () => {
  const chunks = [
    { id: 1, text: "orthogonal", embedding: [0, 1] },
    { id: 2, text: "best", embedding: [1, 0] },
    { id: 3, text: "second", embedding: [0.8, 0.2] },
  ];

  const results = topK([1, 0], chunks, 2);

  assert.deepEqual(
    results.map((result) => result.text),
    ["best", "second"],
  );
  assert.ok(results[0].score > results[1].score);
});
