---
name: verify-jisui
description: じすいログ(献立 PWA、Vite + Solid + Hono on Workers)を手元で起動し、iPhone 幅のブラウザで利用者と同じ操作をして、画面の振る舞いを証拠つきで確かめる。e2e の MCP(mcp__e2e__*)で画面を動かし、seed したローカル D1 に招待で入る。画面に関わる変更を「動いた」と言う前、CLAUDE.md の「画面は iPhone 幅で実際に操作してある」を満たすとき、スクショや動画を PR に貼るときに使う。
---

# verify-jisui

画面を動かす道具は e2e。歩き方・テストの形・`run_code`・録画の細部は `.claude/skills/e2e/` の `mcp` と `writing-tests` を読む。ここに書くのは、じすいログ固有のことだけ。

作業は自分の worktree の根で行う。D1(`.cloudflare/state`)もアプリのポートも worktree ごとに別なので、ほかのタブとはぶつからない。下の `<base>` は、このスキルを読み込んだときに出る Base directory(このファイルのあるフォルダ)。

## 起動

1. 初回か、データをまっさらにしたいとき(デモの家 `hh_demo` を消して作り直す。ほかの家は残る):

   ```bash
   pnpm install && pnpm db:migrate:local && pnpm db:seed:local
   ```

2. 入るための招待を作る。招待は1回しか使えないので、セッションを開くたびに作る(データは消えない):

   ```bash
   node <base>/scripts/invite.ts   # → /join?t=<token>
   ```

3. `mcp__e2e__open_session {config: "<worktree の絶対パス>/e2e.config.ts", target: "iphone", path: "<2の出力>"}`。e2e が `iphone`(390×844)で vite を空いているポートに立てる。返事に `App: http://127.0.0.1:<port>/` が出れば立っている。`config` は省かない。e2e の MCP サーバーは Claude を起動したフォルダ(多くは main のチェックアウト)で立っていて、省くとそこの設定で main のコードと D1 が立ち上がる。返事の `config` の行が自分の worktree になっていることを確かめる。
4. 招待で「わたし」(持ち主)として入る。`/` に着き、タブ「予定」が見えれば使える状態:

   ```js
   // call {tool: "run_code", args: {code: ...}}
   await screen.getByRole('button', 'このままブラウザで使う').tap()
   await screen.getByRole('radio', 'わたし').tap()
   await screen.getByRole('button', '入る').tap()
   await browser.waitForURL('/')
   ```

`mcp__e2e__*` が無いセッションは、`.mcp.json` ができる前に起動したもの。`/exit` してから `claude -r <セッションID>` で開き直し、e2e の MCP サーバーを使うかの確認に許可を出す。worktree に `.mcp.json` が無い(このスキルが入る前の main から切ったブランチ)ときと、開き直せないときは MCP を使わず、台本を `tests/<機能>.e2e.ts` に書いて `pnpm exec e2e run tests/<機能>.e2e.ts:<行>` で流す。ログインは `tests/members.e2e.ts` の `test.setup` が保存する `owner` を `{ session: 'owner' }` で使う。

## 点検

何かおかしいと思ったら、まずこれを流す。読むだけで、何も変えない:

```bash
<base>/scripts/doctor.sh
```

NG が出たら、その行に書いてある直し方に従う。`open_session` が `APP_UNREACHABLE` を返したら、`.e2e/logs/app.log` の末尾を読む。

## 動かす

- まず `observe`。押す・打つ相手は、そこに出た役割と名前で選ぶ(`screen.getByRole('button', '献立に追加')`)。ソースの class や順番は使わない。
- 画面ごとの入り口と、決まった名前は `features/` にある。確かめたい機能のファイルを読んでから歩く。
- 同じ名前のボタンが並ぶ画面(料理の一覧の「献立に追加」、買い物の「家にある」)では、行の `listitem` を `filter({ hasText })` で絞ってから押す。
- Workers AI は呼ばない。`e2e.config.ts` は `CI=true` でアプリを起動するので AI の binding は手元扱いになり、AI を使う操作(材料の読み取りなど)は必ず失敗する。確かめられるのは「失敗したときの画面」まで。それ以上を確かめたように書かない。
- 台本の操作は `screen.*` で書く。`agent.act` と `e2e explore` は使わない(別の Claude が起動し、結果も毎回揺れる)。

## 証拠

- 置き場は worktree の `evidence/<YYYY-MM-DD>-<題>/`(gitignore 済み)。`.e2e/` の下は e2e が `POLICY_DENIED` で断るので使えない。
- スクショは `call {tool: "screenshot", args: {path: "evidence/<日付>-<題>/01-<何の画面>.png"}}`。番号は操作の順につける。
- 証明にするのは、操作の前と後の画面と、その結果できた D1 の行。最後の画面1枚だけでは証明にならない。
- D1 を読む(読むだけ):

  ```bash
  node scripts/d1-local.ts "SELECT ..."
  ```

- 動画は頼まれたときだけ撮る。`start_recording {name: "<題>"}` → 操作 → `stop_recording`。動画は `.e2e/videos/` にできるので、`evidence/<日付>-<題>/` にコピーする。
- 確かめた操作は `tests/<機能>.e2e.ts` の `test(...)` にして、`pnpm exec e2e run tests/<機能>.e2e.ts:<行>` で通す。台本は `test_lines` の出力から書く。利用者から見た決まり(`B-xxx`)として残すならコミットし、その場の確認だけなら消す。CI は `--strict-cache` で `tests/` を全部流す。
- `pnpm test:e2e` と `pnpm db:seed:local` は `hh_demo` を作り直すので、開いているセッションのログインとデータが消える。流す前に `close_session` する。

## 片付け

- `mcp__e2e__close_session`。e2e は自分が起動した vite だけを止める。30分さわらないセッションは e2e が閉じる。
- `pkill vite` のようにプロセス名で止めない。ほかのタブの vite も止まる。
- `evidence/` は消さない。ローカル D1 も消さない(次は `pnpm db:seed:local` で戻る)。
- 確認のためだけに書いた `tests/*.e2e.ts` は消す。
