# 料理

家で作った料理の一覧。品目・反応のタグで絞り込み、好評・ご無沙汰・よく作るで並べ替え、作った人で絞る。詳細で記録とレシピを見て、新しい料理を登録する。

## Sub-features

- `dishes-list`: 一覧と検索(searchbox「料理をさがす」)。行ごとに品目・反応のタグ、「N回」、「最後 …」か「未記録」、「次の予定 …」、ボタン「献立に追加」。
- `dishes-filter`: group「よく使うタグ」の「<タグ>で絞り込む」。押したタグは group「絞り込み中のタグ」の「<タグ>の絞り込みを外す」(`[pressed]`)に移る。作った人(「作った人すべて」「わたしが作った」「パートナーが作った」「ゲストが作った」)。
- `dishes-sort`: group「並び」の「好評」「ご無沙汰」「よく作る」(`[pressed]`)。
- `dishes-no-recipe`: 参考リンク・材料・作り方がどれも空の料理に「レシピがまだ」が付く。1件でもあると「レシピがまだの料理(N)」で絞れる(URL に `recipe=none`)。詳細には「レシピを入れる」(編集画面へ)。
- `dishes-detail`: `/dishes/<id>` の詳細。「この料理の予定」、「作った記録」、「編集」(`/dishes/<id>/edit`)。
- `dishes-new`: 料理を登録する。登録のあと「「<名前>」を登録しました」で作る日を選ぶか「あとで」。

## How to get to it (user POV)

- タブ「料理」(`/dishes`)。
- 料理を登録する入り口は、一覧の見出しの横のリンク「料理を登録」(見た目は「＋ 料理」)だけ。`/dishes/new` に移る。共有シートの `/record?url=` も `/dishes/new?url=` に着く。
- 下部の真ん中のボタンは「献立に追加」で、登録ではない(`plan.md`)。そこで知らない名前を足すと、名前だけの料理ができて一覧に出る。詳しくはあとで料理のページの「編集」から足す。
- 予定の「<料理名>のレシピを見る」で開くシートの「料理のページへ(編集・これまでの記録)」、買い物の料理名のリンク。

## Driving it with e2e MCP

Preconditions: seed 直後。料理は10件(麻婆豆腐・豚の生姜焼き・鶏むね肉の照り焼き・カレーライス・豚汁・肉じゃが・鮭のちゃんちゃん焼き・ナスの揚げびたし・親子丼・回鍋肉)。並びは「好評」が `[pressed]`。

- **絞り込む**: `screen.getByRole('button', '主菜で絞り込む').tap()`。「主菜で絞り込む」は消え、`getByRole('button', '主菜の絞り込みを外す')` が `[pressed]` で出る。一覧の `listitem` は7件(豚汁・ナスの揚げびたし・親子丼が消える)、URL に `tags=t_demo_course_2` が付く。
- **並べ替え**: `screen.getByRole('button', 'ご無沙汰').tap()`。「ご無沙汰」が `[pressed]` になり、作っていない回鍋肉(「未記録」)が最後に来る。URL に `sort=stale` が付く。
- **検索**: `screen.getByRole('searchbox', '料理をさがす').fill('<語>')`。残る行は `observe` で確かめる。
- **詳細**: 行のリンク(名前は料理名で始まる)を `screen.getByRole('link').filter({ hasText: '肉じゃが' }).tap()`。`/dishes/d_demo_04` に移る。
- **登録**: `screen.getByRole('main').getByRole('link', '料理を登録').tap()` で `/dishes/new` に移る → `const d = screen.getByRole('main')` → `d.getByRole('textbox', '料理名(リンクがあれば、あとでもよい)').fill('テスト丼')` → `d.getByRole('button', '主菜').tap()` → `d.getByRole('button', '登録する').tap()`。「「テスト丼」を登録しました」と作る日の選び方が出る。`getByRole('button', 'あとで').tap()` で `/dishes/<新しい id>` に移り、見出し「テスト丼」「この料理の予定」「作った記録」が出る。
- **証拠**: 前と後のスクショと、`SELECT count(*) FROM dishes WHERE household_id = 'hh_demo'`(10 → 11)。2026-12-16 に通しで確かめた。

## Gotchas

- 検索は料理名のほか、材料・作り方・記録のコメントにも当たる(searchbox の placeholder は「料理名・材料・作り方・コメントでさがす」)。`豚` で麻婆豆腐(豚ひき肉)も残る。名前で絞れたかを確かめるなら、ほかに出ない語を使う。
- 「登録する」は、料理名か参考リンクのどちらかを入れると押せる。空のときと、写真を縮めている間は `[disabled]`。
- 作った人のボタンには `[pressed]` が付かない。選んだかは一覧の中身で確かめる。
- 一覧の行の `listitem` には「献立に追加」が1つずつあるので、`getByRole('button', '献立に追加')` は複数に当たる。`getByRole('listitem').filter({ hasText: '<料理名>' })` で絞ってから押す。
- 「レシピの材料をまとめて貼って読み取る」は Workers AI を呼ぶ。ここでは必ず失敗するので、失敗の表示までしか確かめられない。その日の読み取りを使い切ると、ボタンは「今日はもう AI で読めません」で `[disabled]` になる。
- 「写真を選ぶ」は `upload` を使う。`.` で始まるディレクトリのファイルは e2e が断るので、写真は `.cloudflare/` からでなく `public/` などから渡す。
