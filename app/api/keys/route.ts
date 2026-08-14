import { FieldValue } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import { encryptSecret } from "@/lib/kms";
import type { Provider } from "@/lib/types";

export const runtime = "nodejs";

function isProvider(value: unknown): value is Provider {
  return value === "gemini" || value === "openai";
}

export async function GET(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const snapshot = await db.collection("users").doc(user.uid).collection("apiKeys").get();
    const keys = Object.fromEntries(snapshot.docs.map((doc) => [doc.id, { configured: true, lastFour: doc.get("lastFour") }]));
    return NextResponse.json({ keys });
  } catch (error) {
    return respond(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const body = await request.json();
    if (!isProvider(body.provider) || typeof body.apiKey !== "string" || body.apiKey.trim().length < 8) {
      return NextResponse.json({ message: "有効なプロバイダーとAPIキーを入力してください。" }, { status: 400 });
    }
    const apiKey = body.apiKey.trim();
    const ciphertext = await encryptSecret(apiKey);
    await db.collection("users").doc(user.uid).set({ email: user.email ?? null, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    await db.collection("users").doc(user.uid).collection("apiKeys").doc(body.provider).set({
      ciphertext,
      lastFour: apiKey.slice(-4),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ configured: true, lastFour: apiKey.slice(-4) });
  } catch (error) {
    return respond(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const provider = new URL(request.url).searchParams.get("provider");
    if (!isProvider(provider)) return NextResponse.json({ message: "プロバイダーが不正です。" }, { status: 400 });
    await db.collection("users").doc(user.uid).collection("apiKeys").doc(provider).delete();
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return respond(error);
  }
}

function respond(error: unknown) {
  if (error instanceof Response) return NextResponse.json({ message: error.statusText }, { status: error.status });
  console.error("keys route failed", error);
  return NextResponse.json({ message: "キー設定を処理できませんでした。" }, { status: 500 });
}
