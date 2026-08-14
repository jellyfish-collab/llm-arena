import { FieldValue } from "firebase-admin/firestore";
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/firebase-admin";
import type { Answer, Side } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser(request);
    const body: { comparisonId?: unknown; side?: unknown } = await request.json();
    const { comparisonId, side } = body;
    if (typeof comparisonId !== "string" || (side !== "A" && side !== "B")) return NextResponse.json({ message: "投票内容が不正です。" }, { status: 400 });
    const comparisonRef = db.collection("comparisons").doc(comparisonId);
    const voteRef = db.collection("votes").doc(`${comparisonId}_${user.uid}`);
    let revealed: { A: { provider: string; model: string }; B: { provider: string; model: string } } | undefined;

    await db.runTransaction(async (transaction) => {
      const [comparison, vote] = await Promise.all([transaction.get(comparisonRef), transaction.get(voteRef)]);
      if (!comparison.exists || comparison.get("userId") !== user.uid) throw new Error("比較が見つかりません。");
      if (vote.exists) throw new Error("この比較にはすでに投票済みです。");
      const answers = comparison.get("answers") as Record<Side, Answer>;
      const winner = answers[side];
      const loser = answers[side === "A" ? "B" : "A"];
      const winnerRef = db.collection("modelStats").doc(`${winner.provider}_${winner.model}`);
      const loserRef = db.collection("modelStats").doc(`${loser.provider}_${loser.model}`);
      const [winnerStats, loserStats] = await Promise.all([transaction.get(winnerRef), transaction.get(loserRef)]);
      transaction.set(voteRef, { comparisonId, userId: user.uid, side, winner: { provider: winner.provider, model: winner.model }, createdAt: FieldValue.serverTimestamp() });
      transaction.set(winnerRef, { provider: winner.provider, model: winner.model, wins: (winnerStats.get("wins") ?? 0) + 1, losses: winnerStats.get("losses") ?? 0, votes: (winnerStats.get("votes") ?? 0) + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.set(loserRef, { provider: loser.provider, model: loser.model, wins: loserStats.get("wins") ?? 0, losses: (loserStats.get("losses") ?? 0) + 1, votes: (loserStats.get("votes") ?? 0) + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.update(comparisonRef, { votedAt: FieldValue.serverTimestamp() });
      revealed = { A: { provider: answers.A.provider, model: answers.A.model }, B: { provider: answers.B.provider, model: answers.B.model } };
    });
    return NextResponse.json({ revealed });
  } catch (error) {
    if (error instanceof Response) return NextResponse.json({ message: error.statusText }, { status: error.status });
    const message = error instanceof Error ? error.message : "投票を登録できませんでした。";
    return NextResponse.json({ message }, { status: 400 });
  }
}
