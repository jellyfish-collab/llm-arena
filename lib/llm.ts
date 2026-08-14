import type { Answer, Provider } from "./types";

type GenerationInput = { prompt: string; systemInstruction?: string; model: string; apiKey: string };

function maxTokens() {
  const value = Number(process.env.MAX_OUTPUT_TOKENS ?? 2048);
  return Number.isFinite(value) ? Math.min(Math.max(value, 1), 4096) : 2048;
}

async function jsonOrError(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error?.message === "string" ? data.error.message : "モデル呼び出しに失敗しました。");
  return data;
}

export async function generateGemini(input: GenerationInput): Promise<Answer> {
  const startedAt = Date.now();
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(input.model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": input.apiKey },
    body: JSON.stringify({
      systemInstruction: input.systemInstruction ? { parts: [{ text: input.systemInstruction }] } : undefined,
      contents: [{ role: "user", parts: [{ text: input.prompt }] }],
      generationConfig: { maxOutputTokens: maxTokens() },
    }),
  });
  const data = await jsonOrError(response);
  const text = data.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text ?? "").join("") ?? "";
  if (!text) throw new Error("Geminiから回答を取得できませんでした。");
  return { text, model: input.model, provider: "gemini", latencyMs: Date.now() - startedAt };
}

export async function generateOpenAI(input: GenerationInput): Promise<Answer> {
  const startedAt = Date.now();
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${input.apiKey}` },
    body: JSON.stringify({
      model: input.model,
      instructions: input.systemInstruction,
      input: input.prompt,
      max_output_tokens: maxTokens(),
    }),
  });
  const data = await jsonOrError(response);
  const text = typeof data.output_text === "string" ? data.output_text : "";
  if (!text) throw new Error("OpenAIから回答を取得できませんでした。");
  return { text, model: input.model, provider: "openai", latencyMs: Date.now() - startedAt };
}

export async function listModels(provider: Provider, apiKey: string) {
  if (provider === "gemini") {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models", { headers: { "x-goog-api-key": apiKey } });
    const data = await jsonOrError(response);
    return (data.models ?? [])
      .filter((model: { supportedGenerationMethods?: string[] }) => model.supportedGenerationMethods?.includes("generateContent"))
      .map((model: { name: string; displayName?: string }) => ({ id: model.name.replace(/^models\//, ""), label: model.displayName ?? model.name.replace(/^models\//, "") }))
      .sort((a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label));
  }

  const response = await fetch("https://api.openai.com/v1/models", { headers: { Authorization: `Bearer ${apiKey}` } });
  const data = await jsonOrError(response);
  return (data.data ?? [])
    .map((model: { id: string }) => ({ id: model.id, label: model.id }))
    .filter((model: { id: string }) => /^(gpt|o[0-9])/.test(model.id) && !/(audio|realtime|transcribe|tts|image|embedding|moderation|search)/.test(model.id))
    .sort((a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label));
}
