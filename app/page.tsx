"use client";

import { onAuthStateChanged, signInWithPopup, signOut, type User } from "firebase/auth";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { auth, googleProvider } from "@/lib/firebase-client";

type Model = { id: string; label: string };
type KeyState = Partial<Record<"gemini" | "openai", { configured: boolean; lastFour: string }>>;
type Comparison = { id: string; answers: { A: string; B: string }; revealed?: { A: { provider: string; model: string }; B: { provider: string; model: string } } };

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [keys, setKeys] = useState<KeyState>({});
  const [geminiModels, setGeminiModels] = useState<Model[]>([]);
  const [openaiModels, setOpenaiModels] = useState<Model[]>([]);
  const [geminiModel, setGeminiModel] = useState("");
  const [openaiModel, setOpenaiModel] = useState("");
  const [prompt, setPrompt] = useState("");
  const [instruction, setInstruction] = useState("");
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => { if (user) void loadKeys(); }, [user]);

  async function loadKeys() {
    try {
      const data = await apiFetch("/api/keys");
      setKeys(data.keys);
      if (data.keys.gemini) void loadModels("gemini");
      if (data.keys.openai) void loadModels("openai");
    } catch (err) { setError(message(err)); }
  }

  async function loadModels(provider: "gemini" | "openai") {
    try {
      const data = await apiFetch(`/api/models?provider=${provider}`);
      if (provider === "gemini") { setGeminiModels(data.models); setGeminiModel((value) => value || data.models[0]?.id || ""); }
      else { setOpenaiModels(data.models); setOpenaiModel((value) => value || data.models[0]?.id || ""); }
    } catch (err) { setError(message(err)); }
  }

  async function saveKey(event: FormEvent<HTMLFormElement>, provider: "gemini" | "openai") {
    event.preventDefault();
    // React event properties are not reliable after awaiting a network request.
    // Keep the form element itself before the first await.
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const apiKey = String(form.get("apiKey") ?? "");
    setBusy(true); setError("");
    try {
      const result = await apiFetch("/api/keys", { method: "POST", body: JSON.stringify({ provider, apiKey }) });
      setKeys((state) => ({ ...state, [provider]: result }));
      formElement.reset();
      await loadModels(provider);
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }

  async function compare(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setComparison(null);
    try {
      const data = await apiFetch("/api/compare", { method: "POST", body: JSON.stringify({ prompt, systemInstruction: instruction, geminiModel, openaiModel }) });
      setComparison({ id: data.comparisonId, answers: { A: data.answers.A.text, B: data.answers.B.text } });
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }

  async function vote(side: "A" | "B") {
    if (!comparison) return;
    setBusy(true); setError("");
    try {
      const data = await apiFetch("/api/vote", { method: "POST", body: JSON.stringify({ comparisonId: comparison.id, side }) });
      setComparison({ ...comparison, revealed: data.revealed });
    } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }

  if (!user) return <main className="welcome"><div className="hero"><p className="eyebrow">BLIND MODEL COMPARISON</p><h1>LLM Arena</h1><p>Gemini と OpenAI の回答を、先入観なしで比べる。</p><button className="primary" onClick={() => signInWithPopup(auth, googleProvider).catch((err) => setError(message(err)))}>Googleでログイン</button>{error && <p className="error">{error}</p>}</div></main>;

  const ready = Boolean(keys.gemini && keys.openai && geminiModel && openaiModel);
  return <main className="shell">
    <header><div><p className="eyebrow">BLIND MODEL COMPARISON</p><h1>LLM Arena</h1></div><div className="profile"><span>{user.email}</span><button className="text" onClick={() => signOut(auth)}>ログアウト</button></div></header>
    {error && <p className="error" role="alert">{error}</p>}
    {!ready ? <section className="panel"><h2>APIキーを設定</h2><p className="muted">キーはCloud KMSで暗号化して保存され、比較実行時だけサーバー内で使用します。</p><div className="key-grid"><KeyForm provider="Gemini" configured={keys.gemini} disabled={busy} onSubmit={(event) => saveKey(event, "gemini")} /><KeyForm provider="OpenAI" configured={keys.openai} disabled={busy} onSubmit={(event) => saveKey(event, "openai")} /></div></section> : <>
      <section className="panel setup"><h2>新しい比較</h2><form onSubmit={compare}><label>質問<textarea required maxLength={20000} value={prompt} onChange={(event) => setPrompt(event.target.value)} placeholder="比較したい質問を入力" /></label><label>システム指示 <span>任意</span><textarea maxLength={10000} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="例：日本語で簡潔に答えてください" /></label><div className="models"><label>Gemini<select value={geminiModel} onChange={(event) => setGeminiModel(event.target.value)}>{geminiModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label><label>OpenAI<select value={openaiModel} onChange={(event) => setOpenaiModel(event.target.value)}>{openaiModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}</select></label></div><button className="primary" disabled={busy}>{busy ? "回答を生成中…" : "ブラインド比較を開始"}</button></form></section>
      {comparison && <section className="arena"><p className="notice">モデル名は投票後に表示されます。投票は任意です。</p><div className="answers"><Answer side="A" text={comparison.answers.A} reveal={comparison.revealed?.A} /><Answer side="B" text={comparison.answers.B} reveal={comparison.revealed?.B} /></div>{!comparison.revealed ? <div className="vote"><button className="vote-a" disabled={busy} onClick={() => vote("A")}>回答 A がより良い</button><button className="vote-b" disabled={busy} onClick={() => vote("B")}>回答 B がより良い</button><button className="text" onClick={() => setComparison(null)}>投票せず次の比較へ</button></div> : <p className="revealed">投票を記録しました。モデル名を開示しています。</p>}</section>}
    </>}
  </main>;
}

function KeyForm({ provider, configured, disabled, onSubmit }: { provider: string; configured?: { lastFour: string }; disabled: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className="key-form" onSubmit={onSubmit}><h3>{provider}</h3>{configured ? <p className="configured">登録済み •••• {configured.lastFour}</p> : <p className="muted">APIキーを入力してください</p>}<input name="apiKey" type="password" minLength={8} required placeholder={`${provider} APIキー`} autoComplete="off" /><button disabled={disabled} className="secondary">{configured ? "キーを更新" : "キーを登録"}</button></form>;
}

function Answer({ side, text, reveal }: { side: "A" | "B"; text: string; reveal?: { provider: string; model: string } }) {
  return <article className="answer"><div className="answer-header"><span>回答 {side}</span>{reveal && <strong>{reveal.provider === "gemini" ? "Gemini" : "OpenAI"} · {reveal.model}</strong>}</div><pre>{text}</pre></article>;
}

function message(error: unknown) { return error instanceof Error ? error.message : "処理に失敗しました。"; }
