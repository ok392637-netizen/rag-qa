import path from "node:path";
import { fileURLToPath } from "node:url";
import { env, pipeline } from "@xenova/transformers";

const PROJECT_ROOT = fileURLToPath(new URL("../", import.meta.url));
const MODEL_NAME = "Xenova/all-MiniLM-L6-v2";

env.cacheDir = path.join(PROJECT_ROOT, ".cache");

let extractorPromise;

async function getExtractor() {
  if (!extractorPromise) {
    extractorPromise = pipeline("feature-extraction", MODEL_NAME, {
      quantized: true,
    });
  }
  return extractorPromise;
}

export async function embed(input) {
  const isBatch = Array.isArray(input);
  const texts = isBatch ? input : [input];

  if (texts.length === 0) {
    return [];
  }
  if (texts.some((text) => typeof text !== "string" || !text.trim())) {
    throw new TypeError("embedding input must contain non-empty strings");
  }

  const extractor = await getExtractor();
  const output = await extractor(texts, {
    pooling: "mean",
    normalize: true,
  });
  const rows = output.tolist();
  const vectors = rows.map((row) => Float32Array.from(row));

  return isBatch ? vectors : vectors[0];
}

export async function embedMany(texts, batchSize = 16) {
  if (!Array.isArray(texts)) {
    throw new TypeError("texts must be an array");
  }
  if (!Number.isInteger(batchSize) || batchSize <= 0) {
    throw new RangeError("batchSize must be a positive integer");
  }

  const vectors = [];
  for (let index = 0; index < texts.length; index += batchSize) {
    const batch = texts.slice(index, index + batchSize);
    vectors.push(...(await embed(batch)));
  }
  return vectors;
}
