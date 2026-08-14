import { NextRequest } from "next/server";
import { adminAuth } from "./firebase-admin";

export async function requireUser(request: NextRequest) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    throw new Response("ログインが必要です。", { status: 401 });
  }

  try {
    return await adminAuth.verifyIdToken(header.slice(7));
  } catch {
    throw new Response("ログイン情報を確認できません。", { status: 401 });
  }
}
