# じすいログ

同棲中の2人が、作った料理を記録して、次の献立を考えるときに過去の料理から選ぶためのアプリ。スマホのブラウザで使う前提で作っている。設計は [docs/design.md](docs/design.md)。

- TanStack Start(Solid アダプタ)+ Solid 2
- Drizzle ORM + Cloudflare D1(ローカルは wrangler の local D1)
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

# デモデータを入れる(家「わが家」、合言葉 demo、料理10件・記録30件)
# 先にデモの家を消してから入れ直すので、何度流しても同じ中身になる
pnpm db:seed:local

# 開発サーバー
pnpm dev
```

http://localhost:3210 を開き、合言葉 `demo` で入る。local D1 のデータは `.wrangler/state/` にある。

スマホで見るときは `pnpm dev:lan` で起動し、同じ Wi-Fi のスマホから `http://<Mac の IP>:3210` を開く。Mac の IP は `ipconfig getifaddr en0` で分かる(Wi-Fi が en1 の Mac もある)。

### よく使うコマンド

| コマンド | すること |
|---|---|
| `pnpm dev` | 開発サーバー(ポート 3210) |
| `pnpm dev:lan` | 同じ Wi-Fi の端末からも開ける開発サーバー |
| `pnpm test` | vitest(リンク判定、並び替え、入力の検証、合言葉と Cookie の署名) |
| `pnpm typecheck` | `wrangler types` で `worker-configuration.d.ts` を作ってから `tsc --noEmit` |
| `pnpm db:generate` | `src/db/schema.ts` を変えたあと、`drizzle/` にマイグレーションを足す |
| `pnpm db:migrate:local` | local D1 にマイグレーションを流す |
| `pnpm db:seed:local` | local D1 にデモデータを入れ直す |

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

4. Cookie の署名鍵を本番に入れる(ローカルとは別の値にする)

   ```sh
   pnpm exec wrangler secret put SESSION_SECRET
   ```

5. 家とメンバーを作る。合言葉は環境変数で渡す(シェルの履歴に残さないため)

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
- アイコンは `node scripts/make-icons.ts` で作り直せる
