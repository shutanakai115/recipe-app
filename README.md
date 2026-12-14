# じすいログ

同棲中の2人が、作った料理を記録して、次の献立を考えるときに過去の料理から選ぶためのアプリ。スマホのブラウザで使う前提で作っている。仕様はコード(`src/db/schema.ts`、`src/routes/`、`src/lib/`)が正。判断の理由は [じすいログ 設計の判断](https://claude.ai/artifact/6AvPZkn179RU5JmviECZUX) に置く。

- TanStack Start(Solid アダプタ)+ Solid 2
- Drizzle ORM + Cloudflare D1(ローカルは wrangler の local D1)
- 写真は Cloudflare R2(ローカルは wrangler の local R2)
- Tailwind CSS v4、テストは vitest

## 前提ツール

- Node.js 22.18 以上(`scripts/*.ts` を Node でそのまま動かすため。型注釈を Node が読み飛ばせる版が要る)
- pnpm 12(このリポジトリは 12.29 で作った)
- wrangler は devDependency に入っているので、別に入れなくてよい。本番に出すときだけ Cloudflare のアカウントが要る

## ローカルで動かす

```sh
pnpm install

# Cookie の署名鍵を用意する
cp .dev.vars.example .dev.vars
# .dev.vars の SESSION_SECRET を長いランダム文字列に書き換える(例: openssl rand -base64 32 の出力)

# local D1 にテーブルを作る
pnpm db:migrate:local

# デモデータを入れる(家「わが家」、合言葉 demo、メンバー3人・料理10件・記録30件・写真7枚)
# 先にデモの家を消してから入れ直し、写真は local R2 に同じキーで上書きするので、何度流しても同じ中身になる
pnpm db:seed:local

# 開発サーバー
pnpm dev
```

http://localhost:3210 を開き、合言葉 `demo` で入る。local D1 と local R2 のデータは `.wrangler/state/` にある。

スマホで見るときは `pnpm dev:lan` で起動し、同じ Wi-Fi のスマホから `http://<Mac の IP>:3210` を開く。Mac の IP は `ipconfig getifaddr en0` で分かる(Wi-Fi が en1 の Mac もある)。

### よく使うコマンド

| コマンド | すること |
|---|---|
| `pnpm dev` | 開発サーバー(ポート 3210) |
| `pnpm dev:lan` | 同じ Wi-Fi の端末からも開ける開発サーバー |
| `pnpm test` | vitest(リンク判定、並び替え、入力の検証、合言葉と Cookie の署名、メンバーの人数、写真のキー、カレンダーの日付計算) |
| `pnpm typecheck` | `wrangler types` で `worker-configuration.d.ts` を作ってから `tsc --noEmit`(`SESSION_SECRET` の型は `.dev.vars` から作るので、先に `.dev.vars` を用意する) |
| `pnpm db:generate` | `src/db/schema.ts` を変えたあと、`drizzle/` にマイグレーションを足す |
| `pnpm db:migrate:local` | local D1 にマイグレーションを流す |
| `pnpm db:seed:local` | local D1 にデモデータを入れ直し、写真を local R2 に入れる |

## 本番(Cloudflare Workers + D1)に出す

1. Cloudflare にログインする

   ```sh
   pnpm exec wrangler login
   ```

2. 本番の D1 を作り、出てきた `database_id` を `wrangler.jsonc` の `d1_databases[0].database_id` に書く

   ```sh
   pnpm exec wrangler d1 create jisui-log
   ```

3. 本番の D1 にテーブルを作る

   ```sh
   pnpm db:migrate:remote
   ```

   写真を置く R2 のバケットも作る(名前は `wrangler.jsonc` の `r2_buckets[0].bucket_name` と同じにする)

   ```sh
   pnpm exec wrangler r2 bucket create jisui-log-photos
   ```

4. Cookie の署名鍵を本番に入れる(ローカルとは別の値にする)

   ```sh
   pnpm exec wrangler secret put SESSION_SECRET
   ```

5. 家とメンバー(1〜8人)を作る。合言葉は環境変数で渡す(シェルの履歴に残さないため)。メンバーはあとから設定画面でも足せる

   ```sh
   HOUSEHOLD_PASSPHRASE='ふたりで決めた合言葉' node scripts/create-household.ts わが家 わたし パートナー
   pnpm exec wrangler d1 execute DB --remote --file .wrangler/household.sql
   ```

   デモデータで試すだけなら、代わりに `pnpm db:seed:remote` でもよい(合言葉は `demo` になる)。

6. ビルドしてデプロイする

   ```sh
   pnpm run deploy
   ```

   `pnpm deploy` は pnpm 自身の別のコマンドなので、`run` を付ける。

   `pnpm build` のあと `pnpm exec wrangler deploy --dry-run` を流すと、出す前に設定を確かめられる。

## 作りのメモ

- 認証は家単位の合言葉だけ。`/login` のフォームは `/login` に普通の POST で送り、通れば `hh` Cookie(家 id・期限・HMAC 署名)を付ける。JS が無くても入れる
- 家のデータを読み書きするサーバー関数は `householdMiddleware`(`src/server/middleware.ts`)を通し、Cookie の家の行だけを扱う。他の家の料理 id を渡されたら「無い」と同じ 404 を返す
- 参考リンクの種類判定と正規化は `src/lib/link.ts` の表(registry)にまとめてある。種類を足すときはこの表に1行足す
- 写真の付け外しと配信はサーバー関数ではなくサーバールート(`src/routes/api/logs.$logId.photo.ts`・`src/routes/photos.$.ts`、中身は `src/server/photos.ts`)。どちらも Cookie の家を確かめ、他の家の記録・写真は 404 を返す。curl で試すときは `-F photo=@full.jpg -F thumb=@thumb.jpg` で POST する
- メンバーは「外す」と記録画面の★の行と一覧のメンバー別平均から消えるが、過去の★と平均には残る
- アイコンは `node scripts/make-icons.ts` で作り直せる
