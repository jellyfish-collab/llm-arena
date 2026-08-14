import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import { decryptSecret } from "@/lib/kms";
import { listModels } from "@/lib/llm";
import type { Provider } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const provider = new URL(request.url).searchParams.get("provider");
    if (provider !== "gemini" && provider !== "openai") return NextResponse.json({ message: "プロバイダーが不正です。" }, { status: 400 });
    const key = await db.collection("users").doc(user.uid).collection("apiKeys").doc(provider as Provider).get();
    if (!key.exists) return NextResponse.json({ message: `${provider} のAPIキーを先に登録してください。` }, { status: 400 });
    const apiKey = await decryptSecret(key.get("ciphertext"));
    const models = await listModels(provider as Provider, apiKey);
    return NextResponse.json({ models });
  } catch (error) {
    if (error instanceof Response) return NextResponse.json({ message: error.statusText }, { status: error.status });
    console.error("models route failed", error);
    return NextResponse.json({ message: "モデル一覧を取得できませんでした。APIキーを確認してください。" }, { status: 500 });
  }
}
