# 料理

家で作った料理の一覧。反応・品目のタグで絞り込み、好評・ご無沙汰・よく作るで並べ替え、作った人で絞る。詳細で記録とレシピを見て、新しい料理を登録する。

## Sub-features

- `dishes-list`: 一覧と検索(searchbox「料理をさがす」)。
- `dishes-filter`: 「<タグ>で絞り込む」、作った人(「作った人すべて」「わたしが作った」…)。
- `dishes-sort`: 「好評」「ご無沙汰」「よく作る」。
- `dishes-detail`: `/dishes/<id>` の詳細。
- `dishes-new`: `/dishes/new` で登録する。

## How to get to it (user POV)

- タブ「料理」(`/dishes`)。
- 下部の真ん中のボタン「料理を登録」、一覧の見出しの横のリンク「料理」(`/dishes/new`)。
- 予定の「<料理名>のレシピを見る」、買い物の料理名のリンク。

## Driving it with e2e MCP

Preconditions: seed 直後。料理は10件(麻婆豆腐・豚の生姜焼き・鶏むね肉の照り焼き・カレーライス・豚汁・肉じゃが・鮭のちゃんちゃん焼き・ナスの揚げびたし・親子丼・回鍋肉)。

- **絞り込む**: `screen.getByRole('button', '主菜で絞り込む').tap()`。`[pressed]` になり、一覧の `listitem` が主菜だけになる。
- **検索**: `screen.getByRole('searchbox', '料理をさがす').fill('<語>')`。残る行は `observe` で確かめる。
- **詳細**: 行のリンク(名前は料理名で始まる)を `screen.getByRole('link').filter({ hasText: '肉じゃが' }).tap()`。`/dishes/d_demo_04` に移る。
- **登録**: `/dishes/new` で textbox「料理名(リンクがあれば、あとでもよい)」に入れ、品目のボタン(「主菜」など)を押して、「登録する」を押す。「登録する」は空のとき `[disabled]` で、料理名を入れると押せる。
- **証拠**: 一覧の前と後のスクショと、`SELECT name FROM dishes WHERE household_id = 'hh_demo'`。

## Gotchas

- 検索は料理名だけでなく材料にも当たる。`豚` で麻婆豆腐(豚ひき肉)も残る。名前で絞れたかを確かめるなら、材料に出ない語を使う。

- 一覧の行の `listitem` には「献立に追加」が1つずつあるので、`getByRole('button', '献立に追加')` は複数に当たる。`getByRole('listitem').filter({ hasText: '<料理名>' })` で絞ってから押す。
- 「レシピの材料をまとめて貼って読み取る」は Workers AI を呼ぶ。ここでは必ず失敗するので、失敗の表示までしか確かめられない。
- 「写真を選ぶ」は `upload` を使う。`.` で始まるディレクトリのファイルは e2e が断るので、写真は `.cloudflare/` からでなく `public/` などから渡す。
