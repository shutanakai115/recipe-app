# じすいログ

機能は **決める → 試作 → 実装 → 確かめる** の順で作る。決まりの正本は `src/lib/*.spec.test.ts` の仕様テストで、`SPEC.md` の決まりの表はそこから作る。

## 1. 決める

- 画面の流れは Artifact の略図で見せて相談する。
- 決まりごとに具体例を1〜2個書く(Example Mapping)。例が書けないところは**問い**として並べ、ユーザーの答えを待つ。
- データの形のように後から変えにくいものは、選択肢とおすすめを並べて聞く。文言・並び順はおすすめで仮に進め、仮にした分かれ目を報告に載せる。

完了: どの決まりにも具体例があり、答えの出ていない問いが無い。

## 2. 試作

- 決まりを `src/lib` の純粋な関数で書く。入力は引数、結果は戻り値。型とシグネチャから書く(`/architect`)。
- 実装より先に `src/lib/<名前>.spec.test.ts` に仕様テストを書く。形は `members.spec.test.ts`。
  - B は1つの振る舞い。テスト名は `B-001: <使う人から見た決まり>` で、この文がそのまま `SPEC.md` の表に出る。
  - P は操作の順や組み合わせで崩れうる性質。fast-check で、シードを固定する。

完了: `pnpm spec:mutants` が 100%。生き残った変異は、テストの抜けか要らないコードかを判断して直し、報告に書く。

## 3. 実装

- API と画面の判定は、試作の関数を呼んで行う。
- 決めることの無い直し(見た目・遷移)は、問いの答えを待たずに別のコミットで進める。

## 4. 確かめる

完了: `pnpm typecheck`・`pnpm test`・`pnpm spec:all` が通り、`pnpm spec:doc` で `SPEC.md` を作り直してあり、画面は iPhone 幅で実際に操作してある(`.claude/skills/verify-jisui/` の手順で、証拠は `evidence/` に残す)。

## 今あるコード

`src/lib` のファイルは、`stryker.config.json` の `mutate` の除外(`!src/lib/auth.ts` など)に載っていなければ変異テストの範囲に入る。除外に載っているファイルを変えるときは、そのファイルの決まりも仕様テストにして除外から外す。テストはコードの書き方からでなく、ユーザーに聞いた決まりから書く。削るだけの変更(決まりを変えも足しもしない)は対象外。

## Solid

`src/client` を触る前に `.claude/rules/solid-2.md` を読む。該当するファイルを Read・Edit・Write すると自動で読み込まれるが、`sed` などのコマンドで書き換えるときは読み込まれない。

`solid2-agent-kit` を上げたら、`node_modules/solid2-agent-kit/files/` の `skills/solid-2/` を `.claude/skills/solid-2/` に写し、`shared/rules-body.md` の変わったところを `.claude/rules/solid-2.md` に手で反映する。`solid2-kit init` と `sync` は、この `CLAUDE.md` に規則の全文を書き込むので使わない。

## Cloudflare

操作は `cf` で行う(`pnpm exec cf …`)。設定は `cloudflare.config.ts` だけにあり、`@cloudflare/vite-plugin` 2.x のビルドは wrangler ではデプロイできない。D1・Hono の注意は `.claude/rules/worker.md` にあり、`src/db`・`src/worker`・`drizzle` のファイルを Read・Edit・Write すると読み込まれる。

## コメント

`pnpm lint` がコメントを落とす。通るのは `lint/allowed-comments.json` に載ったものだけ。そこへ足してよいのは、こちらで変えられない外の事実(ライブラリの公開されていない内部、SQLite・D1・ブラウザの振る舞い、Stryker の除外とその理由)を書いた英語の1行だけで、ほかはコードと名前で言う。

End-to-end tests use e2e; read .claude/skills/e2e/SKILL.md before writing or running one.
