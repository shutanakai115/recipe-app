# 買い物

予定に置いた料理の材料と、手で足した品目を並べた買い物リスト。買ったらチェック、家にある物は「家にある」で外す。いくつかの料理に使う物はまとめて出る。

## Sub-features

- `shopping-range`: 「今週」「全部」で範囲を切り替える。
- `shopping-bought`: チェックで「買った物」に移す。「買った物を消す」で消す。
- `shopping-home`: 「<品目>は家にある」で「家にある物」に移す。
- `shopping-add`: 「品目を足す」で手で足す。

## How to get to it (user POV)

- タブ「買い物」(リンク名は `<残りの品数> 買い物`)。
- 料理名の見出しのリンクから料理の詳細へ。

## Driving it with e2e MCP

Preconditions: seed 直後。「買った物 2品」(豚バラ肉・卵)、手で足した品目「牛乳」がある。

- **買った**: `screen.getByRole('checkbox', '牛乳').tap()`。見出しが「買った物 3品」になり、`checkbox '牛乳'` が `[checked]`、タブの品数が1減る。ほかの行(`checkbox '玉ねぎ …'`)は外れたまま。
- **家にある**: `screen.getByRole('button', '生姜は家にある').tap()`。行が「家にある物」の折りたたみに移る。
- **証拠**: 前と後のスクショ(後は `screen.getByRole('heading', '買った物 3品').scrollIntoView()` してから撮る)。手で足した品目は `SELECT text, state FROM shopping_items WHERE household_id = 'hh_demo'` で `state` が `null` → `bought`。料理の材料は `shopping_marks` の行。2026-12-16 に通しで確かめた。

## Gotchas

- チェックボックスに `check()` を使うと `ACTION_FAILED` になる。押すと行が「買った物」へ移って作り直されるため。`tap()` で押して、移った先の `checkbox` を `toBeChecked()` で確かめる。
- チェックボックスの名前は品目・料理・量をつないだもの(`玉ねぎ 豚の生姜焼き・親子丼・肉じゃがの分 1と1/2個`)。長い名前は `getByRole('listitem').filter({ hasText: '玉ねぎ' })` で絞る。
- 一度押すと seed の状態に戻らない。同じ道をもう一度歩くときは `pnpm db:seed:local`(セッションも消える)。
