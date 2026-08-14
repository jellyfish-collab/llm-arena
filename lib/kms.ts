import { KeyManagementServiceClient } from "@google-cloud/kms";

const client = new KeyManagementServiceClient();

function keyName() {
  const value = process.env.KMS_KEY_NAME;
  if (!value) throw new Error("KMS_KEY_NAME が設定されていません。");
  return value;
}

export async function encryptSecret(plaintext: string) {
  const [result] = await client.encrypt({
    name: keyName(),
    plaintext: Buffer.from(plaintext, "utf8"),
  });
  if (!result.ciphertext) throw new Error("APIキーを暗号化できませんでした。");
  return Buffer.from(result.ciphertext).toString("base64");
}

export async function decryptSecret(ciphertext: string) {
  const [result] = await client.decrypt({
    name: keyName(),
    ciphertext: Buffer.from(ciphertext, "base64"),
  });
  if (!result.plaintext) throw new Error("APIキーを復号できませんでした。");
  return Buffer.from(result.plaintext).toString("utf8");
}
