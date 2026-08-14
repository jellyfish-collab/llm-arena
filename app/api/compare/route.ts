import { FieldValue } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import { decryptSecret } from "@/lib/kms";
import { generateGemini, generateOpenAI } from "@/lib/llm";
import type { Answer } from "@/lib/types";

export const runtime = "nodejs";

function nonEmpty(value: unknown, maxLength: number) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maxLength;
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const body = await request.json();
    if (!nonEmpty(body.prompt, 20_000) || !nonEmpty(body.geminiModel, 200) || !nonEmpty(body.openaiModel, 200)) {
      return NextResponse.json({ message: "質問と両方のモデルを選択してください。" }, { status: 400 });
    }
    if (body.systemInstruction !== undefined && (typeof body.systemInstruction !== "string" || body.systemInstruction.length > 10_000)) {
      return NextResponse.json({ message: "システム指示が長すぎます。" }, { status: 400 });
    }

    const keys = await Promise.all(["gemini", "openai"].map((provider) => db.collection("users").doc(user.uid).collection("apiKeys").doc(provider).get()));
    if (!keys[0].exists || !keys[1].exists) return NextResponse.json({ message: "GeminiとOpenAIの両方のAPIキーを登録してください。" }, { status: 400 });
    const [geminiKey, openaiKey] = await Promise.all(keys.map((key) => decryptSecret(key.get("ciphertext"))));
    const input = { prompt: body.prompt.trim(), systemInstruction: body.systemInstruction?.trim() || undefined };
    const [gemini, openai] = await Promise.all([
      generateGemini({ ...input, model: body.geminiModel.trim(), apiKey: geminiKey }),
      generateOpenAI({ ...input, model: body.openaiModel.trim(), apiKey: openaiKey }),
    ]);

    const answers: [Answer, Answer] = Math.random() < 0.5 ? [gemini, openai] : [openai, gemini];
    const comparison = db.collection("comparisons").doc();
    await comparison.set({ userId: user.uid, prompt: input.prompt, systemInstruction: input.systemInstruction ?? null, answers: { A: answers[0], B: answers[1] }, createdAt: FieldValue.serverTimestamp() });
    await Promise.all(keys.map((key) => key.ref.update({ lastUsedAt: FieldValue.serverTimestamp() })));
    return NextResponse.json({ comparisonId: comparison.id, answers: { A: { text: answers[0].text }, B: { text: answers[1].text } } });
  } catch (error) {
    if (error instanceof Response) return NextResponse.json({ message: error.statusText }, { status: error.status });
    console.error("comparison failed", error);
    return NextResponse.json({ message: "比較を作成できませんでした。APIキー、モデル、利用上限を確認してください。" }, { status: 500 });
  }
}
