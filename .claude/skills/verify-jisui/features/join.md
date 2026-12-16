# 招待で入る

招待リンクを開いた人が、ブラウザのままか、ホーム画面に追加したアプリで、家のメンバーとして入る。

## Sub-features

- `join-browser`: 「このままブラウザで使う」からメンバーを選んで入る。
- `join-code`: ホーム画面のアプリで、招待コード(`XXXX-XXXX`)を入れて入る。
- `join-used`: 使い終わった招待・期限切れの招待を開く。

## How to get to it (user POV)

- 招待リンク `/join?t=<token>` を開く(設定の「招待リンクとコードを作る」で作ったもの、または `<base>/scripts/invite.ts` の出力)。
- ログインしていない状態で開いた画面。

## Driving it with e2e MCP

Preconditions: `node <base>/scripts/invite.ts` で作った未使用の招待がある。

- **開く**: `open_session {path: "/join?t=<token>"}`。見出し「ホーム画面に追加して使います」、コードのテキスト、ボタン「コードをコピー」「このままブラウザで使う」が出る。
- **入る**: `screen.getByRole('button', 'このままブラウザで使う').tap()` → `screen.getByRole('radio', 'わたし').tap()` → `screen.getByRole('button', '入る').tap()`。`/` に移り、タブ「予定」が出る。
- **証拠**: 入る前と、`/` に着いた画面のスクショ。D1 では `SELECT count(*) FROM sessions WHERE household_id = 'hh_demo'` が1つ増える(seed 直後は0)。

## Gotchas

- 招待は1回しか使えない。2つ目のセッションも、同じセッションでのやり直しも、新しい招待を作る。
- ヘッドレスの Chromium は「ホーム画面に追加できません」の文言になる。iOS Safari の案内は、ここでは出ない。
- `join-code` は standalone 表示(ホーム画面のアプリ)で出る道なので、ブラウザでは歩けない。歩けなかったと報告する。
