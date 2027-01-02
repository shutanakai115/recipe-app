# uMaクッキング

2人暮らしの献立づくりを楽にするアプリ。献立の予定を立てると買い物リストができ、作ったあとに一人ずつ感想を残して、次に作る料理を選ぶときに使う。スマホのホーム画面に追加して使う(PWA)。

アプリの決まりは [`SPEC.md`](SPEC.md) にある(仕様テストから作る)。判断の理由は [じすいログ 設計の判断](https://claude.ai/artifact/6AvPZkn179RU5JmviECZUX) に置く。

## 使っている技術

- 画面: Vite、Solid 2、Tailwind CSS v4、`vite-plugin-pwa`
- API: Cloudflare Workers 上の Hono。画面と同じ Worker で出す
- データ: Cloudflare D1(Drizzle ORM)、写真は R2、材料の文の読み取りは Workers AI
- テスト: vitest、fast-check、Stryker、e2e

## 必要なツール

- Node.js 22.18 以上(`scripts/*.ts` を Node でそのまま動かす)
- pnpm 12
- Cloudflare のアカウント(Workers AI と本番を使うときだけ)。`pnpm exec cf auth login` で入る。wrangler のログインは使われない

## ローカルで動かす

```sh
pnpm install
pnpm db:migrate:local
pnpm db:seed:local
pnpm dev
```

`db:seed:local` が最後に出す招待リンクを開き、「このままブラウザで使う」を押してメンバーを選ぶと入れる。流すたびにデモの家は作り直しになる。

`pnpm dev` は Workers AI だけ本物につなぐ。Cloudflare にログインせずに動かすときは `CI=true pnpm dev` にする(AI の読み取りは失敗する)。スマホで見るときは `pnpm dev:lan` で起動し、同じ Wi-Fi から、起動時に出る Network の URL を開く。

## よく使うコマンド

| コマンド | すること |
|---|---|
| `pnpm dev` | 開発サーバー(ポート 3210。`--port` で変えられる) |
| `pnpm build` / `pnpm preview` | 本番と同じ形にビルドする / それを手元で動かす |
| `pnpm typecheck` | 型検査 |
| `pnpm test` | 単体テストと仕様テスト |
| `pnpm test:e2e` | 画面のテスト。デモの家を作り直してから流す(初回は `pnpm exec e2e-web install chromium`) |
| `pnpm spec:all` | コメントの検査、仕様テスト、変異テスト、層の境界、`SPEC.md` が古くないか |
| `pnpm spec:doc` | `SPEC.md` を仕様テストから作り直す |
| `pnpm db:generate` | `src/db/schema.ts` の変更からマイグレーションを作る |
| `pnpm db:check-migration` | 本番の形をまねたデータでマイグレーションを試す |

## 最初の1台

アプリには招待で入る。最初の1台の招待はコマンドで出し、2台目からはアプリの「設定」で作る。

```sh
pnpm invite:create --local --household わが家
pnpm invite:create --remote --household わが家 --members わたし,パートナー --origin https://cooking.uwagoto.com
```

家が無ければ作り、同じ名前の家があればそこへの招待を出す。招待は24時間のうちに1回だけ使える。

## 本番に出す

main にマージして ci が通ると、`.github/workflows/deploy.yml` が本番の D1 にマイグレーションを流し、デプロイする。流し直すときは、GitHub の Actions の deploy で「Run workflow」を押す。

マイグレーションの前に戻すときは D1 の時点復元を使う(`pnpm exec cf d1 time-travel restore <D1 の ID> --timestamp <流す前の時刻>`)。このリポジトリは公開なので、本番のデータの書き出しは置かない。

初回の準備:

1. `pnpm exec cf d1 create --name jisui-log` で D1 を作り、出た `uuid` を `cloudflare.config.ts` の `DB` の `id` に書く
2. `pnpm exec cf r2 buckets create --name jisui-log-photos` で写真の置き場を作る
3. GitHub の Actions の secret に `CLOUDFLARE_ACCOUNT_ID` と `CLOUDFLARE_API_TOKEN`(「Edit Cloudflare Workers」のテンプレートに D1 の編集を足したトークン)を入れる。無いあいだ、deploy は何もせずに成功で終わる
4. main にマージするか、手元で `pnpm db:migrate:remote` と `pnpm run deploy` を流す(`pnpm deploy` は pnpm の別のコマンド)
5. 「最初の1台」の `--remote` で招待を出す
