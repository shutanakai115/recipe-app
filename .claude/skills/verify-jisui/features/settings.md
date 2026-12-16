# 設定

自分の名前を直し、家のメンバーを見て外し、タグを並べ替え・足し、招待を作り、この端末からログアウトする。

## Sub-features

- `settings-name`: 「あなた: <名前>… 名前を直す」。
- `settings-members`: メンバーの一覧。持ち主以外に「外す」。
- `settings-tags`: 反応・品目・時間のタグと件数。
- `settings-invite`: 「招待リンクとコードを作る」。
- `settings-logout`: 「この端末からログアウト」。

## How to get to it (user POV)

- タブ「設定」(`/settings`)。

## Driving it with e2e MCP

Preconditions: seed 直後。メンバーは わたし(持ち主)・パートナー・ゲスト。

- **メンバー**: `const row = (t) => screen.getByRole('listitem').filter({ hasText: t })`。`row('パートナー').getByRole('button', '外す')` が見え、`row('持ち主').getByRole('button', '外す')` は0件(`tests/members.e2e.ts` の B-003)。
- **招待**: `screen.getByRole('button', '招待リンクとコードを作る').tap()`。image「招待リンクの QR コード」、`/join?t=` で始まるリンクのテキスト、ボタン「リンクをコピー」「コードをコピー」「閉じる」が出る。D1 の `invites` に行が1つ増える。
- **証拠**: 前と後のスクショと、`members`・`invites` の行。

## Gotchas

- 「外す」と「この端末からログアウト」は、押すとセッションやメンバーが消える。そのあとは `pnpm db:seed:local` と新しい招待で入り直す。
- 「あなた」のボタンは名前と「持ち主」が続けて読まれる(`あなた: わたし持ち主 名前を直す`)。`screen.getByRole('region', 'あなた').getByRole('button')` で選ぶ(1件だけ当たる)。
