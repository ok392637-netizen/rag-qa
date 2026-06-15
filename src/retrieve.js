export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) {
    throw new RangeError("vectors must have the same dimensions");
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let index = 0; index < a.length; index += 1) {
    dot += a[index] * b[index];
    normA += a[index] ** 2;
    normB += b[index] ** 2;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function topK(queryEmbedding, chunks, k = 4) {
  if (!Number.isInteger(k) || k <= 0) {
    throw new RangeError("k must be a positive integer");
  }

  return chunks
    .map((chunk, index) => ({
      ...chunk,
      score: cosineSimilarity(queryEmbedding, chunk.embedding),
      _index: index,
    }))
    .sort((a, b) => b.score - a.score || a._index - b._index)
    .slice(0, k)
    .map(({ _index, ...chunk }) => chunk);
}
