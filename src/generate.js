const DEEPSEEK_URL = "https://api.deepseek.com/chat/completions";
const DEEPSEEK_MODEL = "deepseek-chat";

export function buildMessages(question, matches) {
  const context = matches
    .map(
      (match, index) =>
        `[${index + 1}] 来源: ${match.source}，片段: ${match.ord + 1}\n${match.text}`,
    )
    .join("\n\n");

  return [
    {
      role: "system",
      content:
        "你是严谨的文档问答助手。仅根据给定上下文回答，使用 [n] 标注依据。若上下文不足，明确说明不知道，不要编造。",
    },
    {
      role: "user",
      content: `上下文：\n${context}\n\n问题：${question}`,
    },
  ];
}

export function hasDeepSeekKey(apiKey = process.env.DEEPSEEK_API_KEY) {
  return Boolean(apiKey?.trim());
}

export async function generateAnswer(
  question,
  matches,
  {
    apiKey = process.env.DEEPSEEK_API_KEY,
    fetchImpl = globalThis.fetch,
    timeoutMs = 60_000,
  } = {},
) {
  if (!hasDeepSeekKey(apiKey)) {
    return { mode: "retrieval-only", answer: null };
  }

  const response = await fetchImpl(DEEPSEEK_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey.trim()}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      messages: buildMessages(question, matches),
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`DeepSeek request failed (${response.status}): ${body}`);
  }

  const data = await response.json();
  const answer = data.choices?.[0]?.message?.content?.trim();
  if (!answer) {
    throw new Error("DeepSeek returned an empty answer");
  }

  return { mode: "generated", answer };
}
