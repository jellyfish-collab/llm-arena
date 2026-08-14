export type Provider = "gemini" | "openai";
export type Side = "A" | "B";

export type StoredKey = {
  ciphertext: string;
  lastFour: string;
  updatedAt: FirebaseFirestore.FieldValue | FirebaseFirestore.Timestamp;
  lastUsedAt?: FirebaseFirestore.FieldValue | FirebaseFirestore.Timestamp;
};

export type Answer = {
  text: string;
  model: string;
  provider: Provider;
  latencyMs: number;
};

export type Comparison = {
  userId: string;
  prompt: string;
  systemInstruction?: string;
  answers: Record<Side, Answer>;
  createdAt: FirebaseFirestore.FieldValue | FirebaseFirestore.Timestamp;
  votedAt?: FirebaseFirestore.FieldValue | FirebaseFirestore.Timestamp;
};
