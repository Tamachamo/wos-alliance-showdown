# ホワサバ 同盟争覇戦 戦力管理＆シミュレーター

ホワイトアウト・サバイバル（ホワサバ）の同盟争覇戦向け、3レーン（左・中央・右／各最大20部隊・合計60部隊）の戦力管理・共有・戦闘シミュレーションWebアプリです。

## 主な機能

- **相手／味方の3レーン戦力管理（各最大20部隊・計60部隊）**
  - 上部：相手同盟 / 下部：味方同盟
  - レーンごとの合計総力と、相手・味方それぞれの全レーン合計総力を自動計算・表示
  - 単位は `M`（ミリオン）と `B`（ビリオン）に対応。トグル切替に加えて数値入力末尾に `m` / `b` を打つだけで自動切替
- **便利な入力・編集機能**
  - プレイヤー名（任意）＋総力の連続登録
  - **改行区切りの一括インポート**（`たろう 120M`、`1.5B`、`85.5` など混在OK／追記・上書き選択可）
  - **ドラッグ＆ドロップによる自由な並び替え＆レーン間移動**（PCは3レーン間のD&D移動対応、スマホでも各カードの `左/中/右` ワンタップ移動＆ハンドルD&D並び替え対応）
- **戦闘シミュレーター＆自動最適配置**
  - ゲーム準拠の「総力昇順出撃」「1部隊最大2連勝で疲労退場」「戦力比による残存戦力減衰（√(W²−L²)）」で各レーンの勝敗・残存部隊数をリアルタイム試算
  - 1戦ごとの経過を確認できる「戦闘ログ」モーダル
  - 相手戦力の安全マージン補正スライダー（`×0.80` 〜 `×1.30`）
  - 2勝以上・残存戦力最大化を狙う **「味方を自動最適配置」ボタン**（1クリックで元に戻す機能付き）
- **同盟メンバーでの共有＆対戦ルーム履歴（Cloudflare D1）**
  - 4桁パスコード認証（初期設定: **`4838`**）
  - 対戦ごとに複数ルームを保存可能（新規作成時に「味方部隊のみ引き継ぎ」が可能）
  - 自動保存＋定期バックグラウンド同期＋同時編集時の競合保護

---

## Cloudflare Pages + D1 デプロイ手順

### 1. GitHub リポジトリへプッシュ

このフォルダを GitHub の新規リポジトリへプッシュします。

```bash
git init
git add .
git commit -m "Initial commit: wos-alliance-showdown"
git branch -M main
git remote add origin https://github.com/<あなたのユーザー名>/<リポジトリ名>.git
git push -u origin main
```

### 2. Cloudflare D1 データベース作成＆テーブル初期化

Cloudflare ダッシュボードまたは Wrangler CLI で D1 データベースを作成します。

**方法A：Cloudflare ダッシュボードから作成する場合**
1. Cloudflare 管理画面 → **Workers & Pages** → **D1 SQL Database** → **Create**
2. データベース名を `wos-showdown-db` として作成
3. 作成した DB の **Console** タブを開き、`schema.sql` の中身を貼り付けて **Execute** を実行

**方法B：Wrangler CLI から作成する場合**
```bash
npx wrangler d1 create wos-showdown-db
# 出力された database_id を wrangler.toml の YOUR_D1_DATABASE_ID に貼り付け
npx wrangler d1 execute wos-showdown-db --remote --file=./schema.sql
```

### 3. Cloudflare Pages プロジェクト作成

1. Cloudflare 管理画面 → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**
2. プッシュした GitHub リポジトリを選択
3. ビルド設定を入力：
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
4. 一度デプロイを実行

### 4. D1 バインディング＆パスコード設定

1. Pages プロジェクトの **Settings** → **Bindings** → **Add** → **D1 database**
   - **Variable name**: `DB`（※必ず大文字 `DB` にしてください）
   - **D1 database**: `wos-showdown-db` を選択して保存
2. パスコードを変更したい場合（初期値は **`4838`**）：
   - **Settings** → **Variables and Secrets** → **Add**
   - **Variable name**: `APP_PASSCODE`
   - **Value**: 任意の4桁数字（例: `1234`）
3. 設定変更後、**Deployments** タブから **Retry deployment** で再デプロイすると反映されます。

---

## ローカル開発手順

```bash
npm install
npm run build
npm run db:init:local
npm run cf:dev
```
ブラウザで `http://localhost:8788` を開き、パスコード `4838` でログインできます。
