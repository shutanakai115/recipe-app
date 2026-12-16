# 買い物

予定に置いた料理の材料と、手で足した品目を並べた買い物リスト。買ったらチェック、家にある物は「家にある」で外す。いくつかの料理に使う物はまとめて出る。

## Sub-features

- `shopping-range`: group「期間」の「今週」「全部」で範囲を切り替える。
- `shopping-bought`: チェックで「買った物」に移す。もう一度押すと戻る。「買った物を消す」→「消す」で消す。
- `shopping-home`: 「<品目>は家にある」で「家にある物」の折りたたみに移す。そこの「戻す」で戻す。
- `shopping-add`: 「品目を足す」で textbox「足す品目」が出て、「足す」で足す。

## How to get to it (user POV)

- タブ「買い物」(リンク名は `<残りの品数> 買い物`)。
- 料理名の見出しのリンクから料理の詳細へ。

## Driving it with e2e MCP

Preconditions: seed 直後。「買った物 2品」(豚バラ肉・卵)、「家にある物 1品」(塩こしょう)、手で足した品目「牛乳」がある。

- **買った**: `screen.getByRole('checkbox', '牛乳').tap()`。見出しが「買った物 3品」になり、`checkbox '牛乳'` が `[checked]`、タブの品数が1減る。ほかの行(`checkbox '玉ねぎ …'`)は外れたまま。
- **家にある**: `screen.getByRole('button', '玉ねぎは家にある').tap()`。行が消え、「家にある物 2品」になる。
- **証拠**: 前と後のスクショ(後は `screen.getByRole('heading', '買った物 3品').scrollIntoView()` してから撮る)。手で足した品目は `SELECT text, state FROM shopping_items WHERE household_id = 'hh_demo'` で `state` が `null` → `bought`。料理の材料は `shopping_marks` の行(家にあるは `state = 'home'`)。2026-12-16 に通しで確かめた。

## Gotchas

- チェックボックスに `check()` を使うと `ACTION_FAILED` になる。押すと行が「買った物」へ移って作り直されるため。`tap()` で押して、移った先の `checkbox` を `toBeChecked()` で確かめる。
- チェックボックスの名前は品目・料理・量をつないだもの(`玉ねぎ 豚の生姜焼き・親子丼・肉じゃがの分 1と1/2個`)。長い名前は `getByRole('listitem').filter({ hasText: '玉ねぎ' })` で絞る。
- 「家にある」のボタンは見た目の文字が全部「家にある」で、名前(aria-label)が「<品目>は家にある」。`allTextContents()` では見分けられないので、名前で選ぶ。
- 並ぶのは今日以降の、まだ作っていない予定の材料だけ。予定で「いただきます」を押すと、その料理の材料(生姜焼きの生姜など)は消える。
- 「今週」は土曜まで。週の後半は、来週の予定の材料が「今週」から外れ、品目の名前と量も変わる。
- 「買った物を消す」は2段階。続けて出る「消す」は、出てから400ms は押しても効かない。
- 一度押すと seed の状態に戻らない。同じ道をもう一度歩くときは `pnpm db:seed:local`(セッションも消える)。
