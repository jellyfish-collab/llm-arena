# LLM Arena

Gemini と OpenAI API のモデルをブラインド比較する、Firestore ベースの Next.js アプリです。

## 仕様

- Googleログイン必須
- APIキーは Cloud KMS で暗号化して Firestore に保存
- 質問を両プロバイダーへ並列送信し、A/Bとして表示
- 左右のプロバイダー割当は毎回ランダム
- 投票は任意。AまたはBの二択のみ
- 投票後のみモデル名を開示

## ローカル実行

1. `.env.example` を `.env.local` にコピーして Firebase Web App の値と `KMS_KEY_NAME` を設定します。
2. Google Application Default Credentials を設定し、実行者に Firestore と Cloud KMS の権限を付与します。
3. `npm install && npm run dev`

## GCPデプロイ

Cloud Run のサービスアカウントには、最小限として次を付与してください。

- `roles/datastore.user`
- 対象KMS鍵に対する `roles/cloudkms.cryptoKeyEncrypterDecrypter`

Firestore は Native mode を作成し、`firestore.rules` をデプロイしてブラウザからの直接アクセスを拒否します。Cloud Runには `KMS_KEY_NAME` を環境変数として渡し、サービスアカウント鍵を環境変数に置かないでください。

Build the image with `cloudbuild.yaml` so Firebase's public Web configuration is available to the browser bundle, then deploy the resulting image to Cloud Run. See the deployment guide in the project conversation for the complete commands.

Cloud Runは公開エンドポイントにし、アプリ側でIdentity PlatformのFirebase IDトークンを検証します。Cloud Run IAMのログインと混同しないでください。
