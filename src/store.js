import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";

const PROJECT_ROOT = fileURLToPath(new URL("../", import.meta.url));
export const DEFAULT_DB_PATH = path.join(PROJECT_ROOT, "data", "rag.sqlite");

function toBlob(embedding) {
  if (!(embedding instanceof Float32Array)) {
    throw new TypeError("embedding must be a Float32Array");
  }
  return Buffer.from(
    embedding.buffer,
    embedding.byteOffset,
    embedding.byteLength,
  );
}

function fromBlob(blob, dim) {
  if (blob.byteLength !== dim * Float32Array.BYTES_PER_ELEMENT) {
    throw new Error(`invalid embedding blob: expected ${dim} dimensions`);
  }
  const arrayBuffer = blob.buffer.slice(
    blob.byteOffset,
    blob.byteOffset + blob.byteLength,
  );
  return new Float32Array(arrayBuffer);
}

export function init(dbPath = DEFAULT_DB_PATH) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.exec(`
    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      ord INTEGER NOT NULL,
      text TEXT NOT NULL,
      embedding BLOB NOT NULL,
      dim INTEGER NOT NULL,
      UNIQUE(source, ord)
    );
    CREATE INDEX IF NOT EXISTS idx_chunks_source ON chunks(source);
  `);
  return db;
}

export function clear(db) {
  db.exec("DELETE FROM chunks; DELETE FROM sqlite_sequence WHERE name = 'chunks';");
}

export function insert(db, { source, ord, text, embedding }) {
  const statement = db.prepare(`
    INSERT INTO chunks (source, ord, text, embedding, dim)
    VALUES (@source, @ord, @text, @embedding, @dim)
  `);
  return statement.run({
    source,
    ord,
    text,
    embedding: toBlob(embedding),
    dim: embedding.length,
  });
}

export function insertMany(db, chunks) {
  const statement = db.prepare(`
    INSERT INTO chunks (source, ord, text, embedding, dim)
    VALUES (@source, @ord, @text, @embedding, @dim)
  `);
  const transaction = db.transaction((records) => {
    for (const record of records) {
      statement.run({
        source: record.source,
        ord: record.ord,
        text: record.text,
        embedding: toBlob(record.embedding),
        dim: record.embedding.length,
      });
    }
  });
  transaction(chunks);
}

export function all(db) {
  return db
    .prepare("SELECT id, source, ord, text, embedding, dim FROM chunks ORDER BY id")
    .all()
    .map((row) => ({
      ...row,
      embedding: fromBlob(row.embedding, row.dim),
    }));
}
