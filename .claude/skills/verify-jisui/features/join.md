# 招待で入る

招待リンクを開いた人が、ブラウザのままか、ホーム画面に追加したアプリで、家のメンバーとして入る。

## Sub-features

- `join-browser`: 「このままブラウザで使う」からメンバーを選んで入る。「新しい人」を選ぶと textbox「新しい人の名前」が出る。端末の名前(なくてもよい)も付けられる。
- `join-code`: ログインしていない状態でリンク以外の画面を開くと、招待コード(`XXXX-XXXX`)を入れる画面になる。
- `join-used`: 使い終わった招待・期限切れの招待を開くと「この招待リンクは使えません。もう一度招待してもらってください」。

## How to get to it (user POV)

- 招待リンク `/join?t=<token>` を開く(設定の「招待リンクとコードを作る」で作ったもの、または `<base>/scripts/invite.ts` の出力)。
- ログインしていない状態で `/` などを開いた画面。

## Driving it with e2e MCP

Preconditions: `node <base>/scripts/invite.ts` で作った未使用の招待がある。

- **開く**: `open_session {path: "/join?t=<token>"}`。見出し「ホーム画面に追加して使います」、コードのテキスト、ボタン「コードをコピー」「このままブラウザで使う」が出る。
- **入る**: `screen.getByRole('button', 'このままブラウザで使う').tap()` → `screen.getByRole('radio', 'わたし').tap()` → `screen.getByRole('button', '入る').tap()`。`/` に移り、タブ「予定」が出る。
- **コードで入る**: `open_session {path: "/"}`(ログインしていない)で見出し「招待リンクから開いてください」、textbox「ホーム画面に追加したアプリでは、招待のコードを入れる」、ボタン「次へ」(空のとき `[disabled]`)が出る。コードは `/join?t=` の画面に出るものを使う。
- **証拠**: 入る前と、`/` に着いた画面のスクショ。D1 では `SELECT count(*) FROM sessions WHERE household_id = 'hh_demo'` が1つ増える(seed 直後は0)。

## Gotchas

- 招待は1回しか使えない。2つ目のセッションも、同じセッションでのやり直しも、新しい招待を作る。
- ヘッドレスの Chromium は「ホーム画面に追加できません」の文言になる。iOS Safari の案内は、ここでは出ない。
- ホーム画面のアプリ(standalone)だけが、リンクを開いたときに案内を飛ばしてコードの画面に行く。コードを入れる画面そのものはブラウザでも出る。
