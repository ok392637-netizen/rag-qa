# 本地 RAG 文档问答

一个最小但真实可运行的 RAG（Retrieval-Augmented Generation，检索增强生成）作品集项目。它不依赖 LangChain：文档切块、本地 embedding、SQLite 向量存储、余弦检索、prompt 组装和生成调用均由项目直接实现。

## 技术栈

- Node.js 20+，ESM
- `@xenova/transformers` + `Xenova/all-MiniLM-L6-v2` 本地 embedding
- `better-sqlite3`，向量以 `Float32Array` 对应的 BLOB 保存
- DeepSeek OpenAI 兼容接口，模型 `deepseek-chat`
- Node.js 内置 `node:test`

## 数据流

```text
离线入库:
docs/*.md|txt
  -> 递归读取
  -> 500 字符切块（重叠 80）
  -> 本地 embedding
  -> data/rag.sqlite / chunks 表

在线问答:
用户问题
  -> 本地 embedding
  -> 全库余弦相似度
  -> Top-4 文本块
  -> 带 [n] 引用的上下文 prompt
  -> DeepSeek 生成答案
     或未配置 key 时输出 retrieval-only 结果
```

## Quickstart

```bash
npm install
node src/cli.js ingest
node src/cli.js ask "什么是 RAG？"
```

也可以使用 npm scripts：

```bash
npm run ingest
npm run ask -- "向量检索为什么需要切块？"
npm test
```

首次执行 `ingest` 或 `ask` 时会下载 embedding 模型，模型文件约 90 MB，具体大小可能随量化文件和依赖版本变化。模型缓存在项目的 `.cache/`；完成首次下载后，embedding 无需外部 API，可从本地缓存运行。首次下载仍需要网络连接。

## CLI

```text
node src/cli.js ingest [docsDir=./docs]
node src/cli.js ask "问题"
node src/cli.js --help
```

`ingest` 递归读取目标目录下的 `.md` 和 `.txt`。每次运行会先清空已有 `chunks` 数据，再写入当前文档集合。

`ask` 默认检索最相似的 4 个文本块。设置 `DEEPSEEK_API_KEY` 后，它会请求 `https://api.deepseek.com/chat/completions` 并输出带引用的回答。

## 配置 DeepSeek

复制 `.env.example` 为 `.env`，填入自己的 key：

```dotenv
DEEPSEEK_API_KEY=your_key_here
```

不要提交 `.env`。如果环境变量为空，程序不会报错或请求 DeepSeek，而是自动进入 retrieval-only 模式，打印命中文档、片段、相似度和文本摘要。这使得项目在没有生成模型 key 时也能完整演示切块、向量化、存储和检索。

## 数据表

`chunks` 表字段：

| 字段 | 含义 |
| --- | --- |
| `id` | 自增主键 |
| `source` | 相对文档路径 |
| `ord` | 文档内片段序号 |
| `text` | 原始文本块 |
| `embedding` | Float32 向量 BLOB |
| `dim` | 向量维度 |

## 测试

```bash
npm test
```

测试覆盖切块的空输入、短文本、边界重叠、非法参数，以及余弦相似度和 Top-K 排序。

## 已知限制

- 检索采用全库扫描，适合本地演示和小型知识库，不适合海量向量。
- 固定字符切块不感知 Markdown 结构，生产环境可改为按标题和段落递归切分。
- `all-MiniLM-L6-v2` 轻量易运行，但并非所有中文或专业领域的最佳 embedding 模型。
- 当前没有重排序、混合检索、元数据过滤和增量文件变更检测。
