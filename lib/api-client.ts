"use client";

import { auth } from "./firebase-client";

export async function apiFetch(path: string, init: RequestInit = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error("ログインが必要です。");
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  if (init.body) headers.set("Content-Type", "application/json");

  const response = await fetch(path, { ...init, headers, cache: "no-store" });
  const data = await response.json().catch(() => ({ message: "通信に失敗しました。" }));
  if (!response.ok) throw new Error(data.message ?? "通信に失敗しました。");
  return data;
}
