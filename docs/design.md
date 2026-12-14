# 自炊記録アプリ 設計

目的: 次の献立を考えるとき、過去に作った料理から選ぶ・参考にする。同棲中の2人が1つの「家」を共有して使う。

## スタック

- TanStack Start(Solid アダプタ, `@tanstack/solid-start`)+ Solid 2
- Drizzle ORM + Cloudflare D1。ローカルは `@cloudflare/vite-plugin` + wrangler の local D1
- Tailwind CSS v4
- テストは vitest(純粋関数だけ)

## 認証(最小)

- 家(household)単位の合言葉。ユーザーアカウントは持たない
- `/login` で合言葉を入れる → households を走査して PBKDF2(WebCrypto)で照合 → Cookie `hh` = `<householdId>.<expiresAt>.<HMAC-SHA256>`(HttpOnly, SameSite=Lax, Secure は本番のみ, 180日)
- 署名鍵は `SESSION_SECRET`(ローカルは `.dev.vars`)
- サーバー関数はすべて `requireHousehold()` を通し、その household の行だけ読み書きする。他の家の id を渡されたら 404 と同じ扱い
- 将来ユーザーを足すときは `users` / `household_members` を追加する。既存表は変えない

## スキーマ

```
households   id TEXT PK, name TEXT, passphrase_hash TEXT ("pbkdf2$<iter>$<salt>$<hash>"), created_at INTEGER(ms)
members      id TEXT PK, household_id → households CASCADE, name TEXT, sort_order INTEGER, created_at
dishes       id TEXT PK, household_id → households CASCADE, name TEXT, reference_url TEXT NULL,
             ingredients TEXT NOT NULL DEFAULT '[]' (JSON string[] 1行1材料), memo TEXT NULL, created_at
             UNIQUE(household_id, name)
cook_logs    id TEXT PK, dish_id → dishes CASCADE, cooked_on TEXT ('YYYY-MM-DD'), comment TEXT NULL, created_at
             INDEX(dish_id, cooked_on)
log_ratings  log_id → cook_logs CASCADE, member_id → members CASCADE, rating INTEGER CHECK(1..5)
             PK(log_id, member_id)
```

- ★はメンバーごと。1回の記録に、そのとき食べた人の★が1〜2件つく。★0件の記録は作らない(サーバー関数で検証)
- コメントは記録に1つ(2人共通)
- 料理の集計(一覧・詳細で使う):
  - 平均★ = その料理の log_ratings 全件の平均。メンバー別平均も出す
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
| `/days` | 日別リスト |
| `/settings` | メンバー名の変更、ログアウト |

下部タブバー: 記録 / 一覧 / 日別 / 設定。

### 記録画面の動き

- 日付の初期値は端末の今日
- 料理名を打つと、その家の料理を部分一致で候補に出す。選ぶとリンク・材料が入る
- 保存は (household_id, name) で料理を upsert。既存の料理でリンク・材料を書き換えていれば料理側も更新する
- メンバーごとに★の行を出す。どちらか1人の★があれば保存できる
- 保存後は料理名・リンク・材料・★・コメントだけ空にし、日付は残す。画面下に「この日の記録」を出す

### 一覧の並び替え

- rating: 平均★の高い順(同点は回数の多い順)
- stale: 最後に作った日の古い順(★下限と組み合わせて「最近作ってない好評料理」を探す)
- count: 作った回数の多い順
- q は料理名と材料(ingredients の JSON 文字列)に LIKE。min は平均★の下限

## シード

家「わが家」、合言葉 `demo`、メンバー「わたし」「パートナー」。料理10件、記録30件(直近3か月に散らし、並び替えごとに上位が変わるように★と日付を振る)。
