#!/usr/bin/env node

import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { chunkText } from "./chunk.js";
import { embed, embedMany } from "./embed.js";
import { generateAnswer } from "./generate.js";
import { topK } from "./retrieve.js";
import { all, clear, init, insertMany } from "./store.js";

const DEFAULT_DOCS_DIR = "./docs";
const DEFAULT_TOP_K = 4;

function printHelp() {
  console.log(`本地 RAG 文档问答

用法:
  node src/cli.js ingest [docsDir=./docs]
  node src/cli.js ask "问题"
  node src/cli.js --help

说明:
  ingest  递归读取 .md/.txt，切块并写入本地 SQLite
  ask     检索 top-${DEFAULT_TOP_K} 片段；有 DeepSeek key 时生成答案，否则仅输出检索结果`);
}

async function listDocuments(rootDir) {
  const files = [];

  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        await walk(fullPath);
      } else if (
        entry.isFile() &&
        [".md", ".txt"].includes(path.extname(entry.name).toLowerCase())
      ) {
        files.push(fullPath);
      }
    }
  }

  await walk(rootDir);
  return files;
}

async function ingest(docsDirArg = DEFAULT_DOCS_DIR) {
  const docsDir = path.resolve(docsDirArg);
  const files = await listDocuments(docsDir);
  if (files.length === 0) {
    throw new Error(`未在 ${docsDir} 找到 .md 或 .txt 文档`);
  }

  const records = [];
  for (const filePath of files) {
    const text = await fs.readFile(filePath, "utf8");
    const source = path.relative(docsDir, filePath).replaceAll("\\", "/");
    const chunks = chunkText(text);
    chunks.forEach((chunk, ord) => {
      records.push({ source, ord, text: chunk });
    });
  }
  if (records.length === 0) {
    throw new Error("文档均为空，没有可写入的内容");
  }

  console.log(
    `发现 ${files.length} 个文档，正在为 ${records.length} 个文本块生成 embedding...`,
  );
  const embeddings = await embedMany(records.map((record) => record.text));
  const db = init();

  try {
    clear(db);
    insertMany(
      db,
      records.map((record, index) => ({
        ...record,
        embedding: embeddings[index],
      })),
    );
  } finally {
    db.close();
  }

  console.log(`写入完成：${records.length} 个文本块。`);
}

function snippet(text, maxLength = 180) {
  const compact = text.replace(/\s+/g, " ").trim();
  return compact.length > maxLength
    ? `${compact.slice(0, maxLength)}...`
    : compact;
}

function printMatches(matches, { includeScore = false } = {}) {
  matches.forEach((match, index) => {
    const score = includeScore ? `，相似度 ${match.score.toFixed(4)}` : "";
    console.log(
      `[${index + 1}] ${match.source}（片段 ${match.ord + 1}${score}）\n${snippet(match.text)}`,
    );
  });
}

async function ask(question) {
  if (!question?.trim()) {
    throw new Error('请提供问题，例如：node src/cli.js ask "什么是 RAG？"');
  }

  const db = init();
  let chunks;
  try {
    chunks = all(db);
  } finally {
    db.close();
  }
  if (chunks.length === 0) {
    throw new Error("知识库为空，请先运行 node src/cli.js ingest");
  }

  const queryEmbedding = await embed(question.trim());
  const matches = topK(queryEmbedding, chunks, DEFAULT_TOP_K);
  const result = await generateAnswer(question.trim(), matches);

  if (result.mode === "retrieval-only") {
    console.log("未设置 DEEPSEEK_API_KEY，已进入 retrieval-only 模式。\n");
    printMatches(matches, { includeScore: true });
    return;
  }

  console.log(`答案：\n${result.answer}\n\n引用来源：`);
  printMatches(matches);
}

async function main() {
  const [command, ...args] = process.argv.slice(2);

  if (!command || ["--help", "-h", "help"].includes(command)) {
    printHelp();
    return;
  }

  if (command === "ingest") {
    await ingest(args[0]);
    return;
  }

  if (command === "ask") {
    await ask(args.join(" "));
    return;
  }

  printHelp();
  throw new Error(`未知子命令: ${command}`);
}

main().catch((error) => {
  console.error(`错误：${error.message}`);
  process.exitCode = 1;
});
