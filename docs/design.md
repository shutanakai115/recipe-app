# 自炊記録アプリ 設計

目的: 次の献立を考えるとき、過去に作った料理から選ぶ・参考にする。同棲中の2人が1つの「家」を共有して使う(メンバーは1〜8人まで足せる)。

## スタック

- TanStack Start(Solid アダプタ, `@tanstack/solid-start`)+ Solid 2
- Drizzle ORM + Cloudflare D1。ローカルは `@cloudflare/vite-plugin` + wrangler の local D1
- 写真は Cloudflare R2(binding `PHOTOS`)。ローカルは vite plugin の local R2
- Tailwind CSS v4
- テストは vitest(純粋関数だけ)

## 認証(最小)

- 家(household)単位の合言葉。ユーザーアカウントは持たない
- `/login` で合言葉を入れる → households を走査して PBKDF2(WebCrypto)で照合 → Cookie `hh` = `<householdId>.<expiresAt>.<HMAC-SHA256>`(HttpOnly, SameSite=Lax, Secure は本番のみ, 180日)
- 署名鍵は `SESSION_SECRET`(ローカルは `.dev.vars`)
- サーバー関数はすべて `requireHousehold()` を通し、その household の行だけ読み書きする。他の家の id を渡されたら 404 と同じ扱い
- 写真のアップロードと配信はサーバールート(`/api/logs/$logId/photo`・`/photos/*`)。どちらも Cookie の家を読み、他の家の記録・写真は 404
- 将来ユーザーを足すときは `users` / `household_members` を追加する。既存表は変えない

## スキーマ

```
households   id TEXT PK, name TEXT, passphrase_hash TEXT ("pbkdf2$<iter>$<salt>$<hash>"), created_at INTEGER(ms)
members      id TEXT PK, household_id → households CASCADE, name TEXT, sort_order INTEGER,
             archived_at INTEGER NULL(外した時刻 ms), created_at
dishes       id TEXT PK, household_id → households CASCADE, name TEXT, reference_url TEXT NULL,
             ingredients TEXT NOT NULL DEFAULT '[]' (JSON string[] 1行1材料), memo TEXT NULL, created_at
             UNIQUE(household_id, name)
cook_logs    id TEXT PK, dish_id → dishes CASCADE, cooked_on TEXT ('YYYY-MM-DD'), comment TEXT NULL,
             photo_key TEXT NULL(R2 の写真), created_at
             INDEX(dish_id, cooked_on)
log_ratings  log_id → cook_logs CASCADE, member_id → members CASCADE, rating INTEGER CHECK(1..5)
             PK(log_id, member_id)
```

- ★はメンバーごと。1回の記録に、そのとき食べた人の★が1件以上つく。★0件の記録は作らない(サーバー関数で検証)
- コメントは記録に1つ(2人共通)
- 料理の集計(一覧・詳細で使う):
  - 平均★ = その料理の log_ratings 全件の平均(外したメンバーの★も入る)。メンバー別平均は外していないメンバーの分だけ出す
  - 作った回数 = cook_logs の件数
  - 最後に作った日 = MAX(cooked_on)
  - 記録0件の料理は「未記録」。並び替えでは常に末尾

## 参考リンク

`src/lib/link.ts` に、ホスト名とパスで種類を決める表(registry)を置く。分岐を画面に散らさない。

| kind | 判定 | 表示 |
|---|---|---|
| instagram-reel | instagram.com の `/reel/` `/reels/` | Instagram リール |
| instagram-post | instagram.com の `/p/` | Instagram 投稿 |
| cookpad | cookpad.com | Cookpad |
| youtube | youtube.com / youtu.be | YouTube |
| web | それ以外の http(s) | ホスト名 |

保存時に正規化する: `utm_*` `igsh` `igshid` `si` `fbclid` を外す。http(s) 以外は弾く。

## ルート

| パス | 内容 |
|---|---|
| `/login` | 合言葉 |
| `/` | `/dishes` へ |
| `/record` | 記録。`?date=` `?url=` を受け取る |
| `/dishes` | 一覧(メイン)。`?sort=rating\|stale\|count&q=&min=` |
| `/dishes/$id` | 詳細・履歴・記録の削除 |
| `/dishes/$id/edit` | 料理の編集・削除 |
| `/days` | 月のカレンダー。`?month=YYYY-MM&day=YYYY-MM-DD` |
| `/settings` | メンバーの追加・名前・並び順・外す・戻す、ログアウト |
| `/photos/<photo_key>/(full\|thumb).jpg` | 写真の配信(サーバールート) |
| `/api/logs/$logId/photo` | 写真を付ける・差し替える(POST)、外す(DELETE)(サーバールート) |

下部タブバー: 記録 / 一覧 / 日別 / 設定。

### 記録画面の動き

- 日付の初期値は端末の今日
- 料理名を打つと、その家の料理を部分一致で候補に出す。選ぶとリンク・材料が入る
- 保存は (household_id, name) で料理を upsert。既存の料理でリンク・材料を書き換えていれば料理側も更新する
- メンバーごとに★の行を出す。どちらか1人の★があれば保存できる
- メンバーごとに★の行を出すのは外していないメンバーだけ。8人でも1人1行(名前+★5つ)で1画面に収まる
- 写真は1枚まで選べる。選んだ時点でブラウザで縮小し、記録を保存したあとにその記録へ付ける。写真だけ送れなかったときは記録は残し、「この日の記録」から付け直してもらう
- 保存後は料理名・リンク・材料・★・コメント・写真だけ空にし、日付は残す。画面下に「この日の記録」を出す。各行で写真を付ける・差し替える・外す

### 一覧の並び替え

- rating: 平均★の高い順(同点は回数の多い順)
- stale: 最後に作った日の古い順(★下限と組み合わせて「最近作ってない好評料理」を探す)
- count: 作った回数の多い順
- q は料理名と材料(ingredients の JSON 文字列)に LIKE。min は平均★の下限

## メンバー

- 外していないメンバーは1〜8人。サーバー関数で検証する(`src/lib/members.ts` の純粋関数 + 人数の確認と書き込みを1つの SQL 文にして、同時に操作されても範囲を外れない)
  - 追加・戻すは、外していないメンバーが8人なら弾く
  - 外すは、外していないメンバーが1人なら弾く
- 外す = `archived_at` に時刻を入れる(行は消さない)。過去の★と料理の平均には残る。記録画面の★の行・一覧と詳細のメンバー別平均には出さない。外したメンバーには新しい★を付けられない(saveLog で弾く)
- 外したメンバーは設定画面の下に並び、「戻す」で並び順の末尾に戻る
- 並び替えは、外していないメンバー全員の id を新しい順に送る。今の顔ぶれと合わなければ弾く

## 写真

- 1回の記録に1枚。`cook_logs.photo_key` = `<家 id>/<記録 id>/<乱数>`。R2 には `<photo_key>/full.jpg`(長辺1600px)と `<photo_key>/thumb.jpg`(長辺320px)の2つを置く
- 縮小はブラウザで行う(`<img>` で読み、canvas で JPEG にする。EXIF の向きは `<img>` が反映する)。`<input type=file accept="image/*">` で、capture は付けない(iOS でカメラかライブラリかを選べるように)
- サーバーは JPEG の先頭バイトと大きさ(本体3MB・サムネイル512KBまで)を確かめる
- 差し替えると乱数が変わるので URL も変わる。配信は `Cache-Control: private, max-age=31536000, immutable`
- 書く順: 新しい写真を R2 に置く → 前の photo_key の読み出しと書き換えを1つのバッチで行う → 前の写真を R2 から消す。記録が途中で消えていたら、置いた写真を消して 404
- 記録の削除・料理の削除では、行を消すのと同じバッチで photo_key を読み、行を消したあとに R2 から消す。R2 の削除に失敗しても行は消えたままにし、ログに残す
- 一覧のカードには、その料理の一番新しい写真のサムネイル。詳細の履歴・日別の一覧はサムネイルをタップすると大きく出る

## 日別のカレンダー

- `/days` は月のカレンダー(日曜始まり)。`?month=` が無ければ日本時間の今月。前月・次月・今月へ移れる
- マスには、その日の写真のサムネイル(写真が無ければ最初の記録の料理名の頭文字)と、2件以上なら件数を出す。今日のマスは色を変える
- 日をタップすると `?day=` が付き、カレンダーの下にその日の記録(料理名・★・コメント・写真)と「＋ この日に足す」を出す
- 日付の計算(月初の曜日・月末・うるう年・週の並び)は `src/lib/calendar.ts` の純粋関数

## シード

家「わが家」、合言葉 `demo`、メンバー「わたし」「パートナー」「ゲスト」。料理10件、記録30件(直近3か月に散らし、並び替えごとに上位が変わるように★と日付を振る)。写真は7件の記録に単色の JPEG(`scripts/solid-jpeg.ts` で作る)を付け、R2 にも入れる。写真のキーは固定なので、何度流しても同じ中身になる。
