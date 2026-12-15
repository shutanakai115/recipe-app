# じすいログ

同棲中の2人が、作ったものを評価して、次の献立を立てるのを楽にするためのアプリ。前もって献立の予定を立てると材料の買い物リストが自動ででき、作った日に予定の状態(予定どおり作った・別の料理を作った・作らなかった)と、一人ずつの反応のタグとコメントを付ける。食べた物を全部記録する機能は持たない。スマホのホーム画面に追加して使う前提で作っている(PWA)。仕様はコード(`src/db/schema.ts`、`src/worker/`、`src/client/`、`src/lib/`)が正。判断の理由は [じすいログ 設計の判断](https://claude.ai/artifact/6AvPZkn179RU5JmviECZUX) に置く。

- 画面は Vite + Solid 2 の SPA(ルーターは `@solidjs/router` 2.x)
- API は Cloudflare Workers 上の Hono。画面からは Hono の型付きクライアント(`hc`)で呼ぶ
- 1つの Worker が、静的アセット(Workers static assets、知らないパスは `index.html`)と `/api/*`・`/photos/*` を出す
- Drizzle ORM + Cloudflare D1、写真は Cloudflare R2(ローカルは wrangler の local D1・local R2)
- PWA は `vite-plugin-pwa`。Tailwind CSS v4、テストは vitest

## 前提ツール

- Node.js 22.18 以上(`scripts/*.ts` を Node でそのまま動かすため。型注釈を Node が読み飛ばせる版が要る)
- pnpm 12(このリポジトリは 12.29 で作った)
- wrangler は devDependency に入っているので、別に入れなくてよい。Cloudflare のアカウントは、本番に出すときと、材料の入力欄で貼った文を分けるとき(`pnpm dev` でも本物の Workers AI を呼ぶ。`pnpm exec wrangler login` で入っておく)に要る

## ローカルで動かす

```sh
pnpm install

# local D1 にテーブルを作る
pnpm db:migrate:local

# デモデータを入れる(家「わが家」、メンバー3人・初めのタグ・料理10件(何人分・材料・品目のタグつき)・記録30件(2人分の反応とコメント・作った人・写真7枚)・
# 時間と状態の付いた献立の予定9件(昨日の予定は状態なし)・買い物リストの印2件・手で足した物2品)
# 先にデモの家を消してから入れ直し、写真は local R2 に同じキーで上書きするので、何度流しても同じ中身になる。
# 最後に、デモの家に入るための開発用の招待(リンクとコード)を出す。招待だけは流すたびに新しくなる
pnpm db:seed:local

# 開発サーバー(ポート 3210)
pnpm dev
```

seed が出した招待リンク(`http://localhost:3210/join?t=…`)を開き、「あなたは誰ですか」でメンバーを選ぶと入れる。ブラウザで開くとホーム画面への追加の手引きが出るので、PC で試すときは下の「このままブラウザで使う」を押す。ほかのポートで動かすときは `SEED_ORIGIN=http://localhost:3212 pnpm db:seed:local` のように招待 URL の頭を変えられる。local D1 と local R2 のデータは `.wrangler/state/` にある。

スマホで見るときは `pnpm dev:lan` で起動し、同じ Wi-Fi のスマホから `http://<Mac の IP>:3210` を開く。Mac の IP は `ipconfig getifaddr en0` で分かる(Wi-Fi が en1 の Mac もある)。2台目からは、入っている端末の「設定」→「招待リンクとコードを作る」で招待する。

### よく使うコマンド

| コマンド | すること |
|---|---|
| `pnpm dev` | 開発サーバー(ポート 3210。`--port` で変えられる) |
| `pnpm dev:lan` | 同じ Wi-Fi の端末からも開ける開発サーバー |
| `pnpm build` | `dist/client`(画面・`sw.js`・`manifest.webmanifest`)と `dist/jisui_log`(Worker)を作る |
| `pnpm preview` | ビルドしたものを手元の Worker で動かす(PWA を確かめるとき) |
| `pnpm test` | vitest(リンク判定、並び替え、入力の検証、token・招待・コード・Cookie、家の持ち主とメンバーの操作の権限、写真のキー、カレンダーの日付計算(週・月)、ホーム画面への追加の案内、材料の1行の分割、人数の倍率と丸め、予定から計算する買い物リスト(合計・内訳ごとの印・期間)、予定の状態と前の日の予定を聞く判定、献立に追加するシートのおすすめ、反応の数、タグの検索の組み立てとかなのそろえ方、買い物の印の貯め方と衝突、レシピのページの読み取り(保存したクラシル・白ごはん.com のページ)と取りに行ってよい URL、前に使った材料の候補、材料の文を LLM に読ませるかの判定と失敗したときのルールのパーサーへの戻し) |
| `pnpm spec` | `src/lib` のテスト(仕様テストを含む) |
| `pnpm spec:mutants` | Stryker で `stryker.config.json` の `mutate` のファイルをわざと壊し、テストが全部落ちるかを見る(100% でないと落ちる) |
| `pnpm spec:arch` | `src/lib` が `src/db`・`src/worker`・`src/client` を import していないかを見る |
| `pnpm spec:doc` | 下の「決まり」の表を仕様テストから作り直す(`--check` で古いかだけを見る) |
| `pnpm typecheck` | `wrangler types` で `worker-configuration.d.ts` を作ってから `tsc --noEmit` |
| `pnpm db:generate` | `src/db/schema.ts` を変えたあと、`drizzle/` にマイグレーションを足す |
| `pnpm db:migrate:local` | local D1 にマイグレーションを流す |
| `pnpm db:check-migration` | 0009 より後のマイグレーションを、本番の形をまねた手元のデータ(`scripts/migration-check/`)で流し、移す前と後を比べる。いつもの local D1 には触らない |
| `node scripts/check-icons.ts` | 画面の文字に、絵文字や記号をアイコン代わりに使っていないかを見る(アイコンは `src/client/components/Icon.tsx` の線の SVG) |
| `pnpm db:ingredients:local` | 前の版の材料(「豚バラ肉 200g」のような1行の文字)を名前・量・単位に分けて書き直す。何度流してもよい(本番は `db:ingredients:remote`) |
| `pnpm db:seed:local` | local D1 にデモデータを入れ直し、写真を local R2 に入れ、開発用の招待を出す |
| `node scripts/ingredient-reading-bench/run.ts` | 材料の文を LLM で分ける精度比べ(`cases.ts` の正解の表で、Workers AI のモデルとルールのパーサーを採点する)。`CF_ACCOUNT_ID` と `CF_API_TOKEN`(`pnpm exec wrangler auth token`)が要り、Neuron を使う |
| `pnpm invite:create` | 家を指定して招待(リンクとコード)を出す。家が無ければ作る(下の「最初の1台」) |

## ログイン(招待)

合言葉は無い。端末ごとに招待を使って入る。

- 招待はリンク(`/join?t=…`)と8文字のコード(`ABCD-EFGH`)の組。24時間のうちに1回だけ使え、どちらかを使えば両方とも使えなくなる。期限切れ・使用済み・存在しない招待は、どれも同じ「この招待リンクは使えません」になる
- 招待をブラウザで開くと、招待はまだ使わずに、ホーム画面に追加する手順とコードを出す。iPhone はホーム画面のアプリと Safari で Cookie が別なので、ホーム画面のアプリを開いて、未ログインの画面にコードを入れて入る。PC などは「このままブラウザで使う」でそのブラウザで入れる
- コードの照合は接続元の IP ごとに失敗を数え、5回続けて違えば30秒、そのあとは倍ずつ(最大1時間)待たせる
- 入ると、その端末のセッション(`sessions`)ができる。Cookie `sid` にはランダムな token(32バイト)だけを置き、DB には SHA-256 のハッシュを置く。HttpOnly・SameSite=Lax・1年(https では Secure)。最後に使った日は1時間ごとに書き直し、そのとき Cookie の期限も延ばす
- 端末を使う人(記録の「作った人」の初期値)は、招待で入ったときに選んだメンバーで決まり、あとから変えられない
- 家の持ち主(`households.owner_member_id`)は、招待で最初に入った人(前からある家は一番古いメンバー)。メンバーを外す・戻す、ほかの端末をログアウトさせるのは持ち主だけで、API でも 403 で断る。持ち主は外せない。メンバーを外すと、その人の端末はログアウトする
- 招待は誰でも作れる。メンバーを足すのは招待で入るときの「新しい人」だけ。名前は自分の名前だけ直せる(設定の「あなた」)。メンバーは足した順に並ぶ
- 自分の端末のログアウトは誰でもできる。ログイン中の端末の一覧は設定の下にたたんである(どのメンバーの端末か・最後に使った日)

### 最初の1台

```sh
# ローカル。家「わが家」が無ければ作り、招待を出す
pnpm invite:create --local --household わが家

# 本番。--origin に本番の URL を渡す。--members で最初のメンバーも一緒に作れる
pnpm invite:create --remote --household わが家 --members わたし,パートナー --origin https://jisui-log.<アカウント>.workers.dev
```

メンバーを作らなくても、招待を開いた画面の「新しい人」で足せる(1〜8人)。同じ名前の家がもうあれば、その家(一番古いもの)に招待を足す。

## PWA を確かめる

1. `pnpm build` で `dist/client/sw.js` と `dist/client/manifest.webmanifest` ができることを見る
2. `pnpm preview` で開き、Chrome の DevTools の Application タブで、Service Worker が動いていることと、Manifest が読めていることを見る
3. 一度いくつかの画面を開いてから、Network を Offline にして読み直す。前に開いた画面は前回の内容で出て、上に「オフラインです」の帯が出る。記録を保存しようとすると「オフラインなので送れませんでした」が出る。あとで送れるのは買い物リストの印だけで、端末(localStorage)に貯め、つながったときと画面に戻ったときに送る
4. コードを少し変えて `pnpm build` し直し、開いたままの画面を読み直すと、画面下に「新しい版があります・更新」が出る

キャッシュの中身: アプリの外枠(HTML・JS・CSS・アイコン)は precache、`GET /api/*` は NetworkFirst(招待の `/api/join` は除く)、写真は CacheFirst。ログアウトすると、この端末に残した API の内容と写真を消す。

## 本番(Cloudflare Workers + D1 + R2)に出す

1. Cloudflare にログインする

   ```sh
   pnpm exec wrangler login
   ```

2. 本番の D1 を作り、出てきた `database_id` を `wrangler.jsonc` の `d1_databases[0].database_id` に書く

   ```sh
   pnpm exec wrangler d1 create jisui-log
   ```

3. 本番の D1 にテーブルを作り、写真を置く R2 のバケットを作る(名前は `wrangler.jsonc` の `r2_buckets[0].bucket_name` と同じにする)

   ```sh
   pnpm db:migrate:remote
   pnpm exec wrangler r2 bucket create jisui-log-photos
   ```

4. ビルドしてデプロイする

   ```sh
   pnpm run deploy
   ```

   `pnpm deploy` は pnpm 自身の別のコマンドなので、`run` を付ける。`pnpm build` のあと `pnpm exec wrangler deploy --dry-run` を流すと、出す前に設定を確かめられる。

5. 最初の1台を入れる招待を出す(上の「最初の1台」の `--remote`)。デモデータで試すだけなら、代わりに `SEED_ORIGIN=https://… pnpm db:seed:remote` でもよい

`@cloudflare/vite-plugin` は 1.x のままにする(2.x は wrangler でデプロイできない)。

## 決まり(仕様テスト)

画面や DB に触れない決まりは `src/lib` の純粋な関数に置き、`src/lib/*.spec.test.ts` に ID つきのテストで書く。B は1つの振る舞い、P は fast-check で乱数の入力を試す性質。下の表は `pnpm spec:doc` がテストの名前から作る。手で直さない(CI の `pnpm spec:doc --check` が落ちる)。

<!-- spec:start -->
### `src/lib/ingredient-reading.spec.test.ts`

| ID | 決まり |
|---|---|
| B-001 | 1つの材料を1行で打っただけなら(うしろに改行がついていても)、LLM に読ませずルールのパーサーで分ける |
| B-002 | 量の分数(「1/3本」)は、材料の区切りとみなさない |
| B-003 | 何行も貼った文は LLM に読ませる |
| B-004 | 1行に「／」「/」「、」「,」「・」「。」「;」で並べた文は LLM に読ませる |
| B-005 | 「各」でまとめた量(「しょうゆ・酢 各大さじ1」)は LLM に読ませる |
| B-006 | LLM が返した材料をそのまま行にし、単位の書き方はルールのパーサーとそろえる(cc は ml) |
| B-007 | LLM が材料は無いと答えたら、行は足さない |
| B-008 | 返事がコードの囲み(```json)で包まれていても、配列だけでも読む |
| B-009 | LLM が失敗したら(無料枠切れ・時間切れなど)、ルールのパーサーで分ける |
| B-010 | 読めない返事・形の違う返事・材料の行にできない値が混じった返事は、全部捨ててルールのパーサーで分ける |
| P-001 | LLM がどんな返事をしても、足す行は材料の表に保存できる形になる |
| P-002 | LLM が失敗したときの行は、ルールのパーサーだけで分けた行と同じ |

### `src/lib/members.spec.test.ts`

| ID | 決まり |
|---|---|
| B-001 | 持ち主は、ほかのメンバーを外せる |
| B-002 | 持ち主でない人は、誰も外せない |
| B-003 | 持ち主自身は外せない(家から持ち主がいなくならない) |
| B-004 | 自分の名前は直せる |
| B-005 | ほかの人の名前は、持ち主でも直せない |
| B-006 | 外した人を戻せるのは持ち主だけで、8人を超えては戻せない |
| P-001 | どんな操作の並びのあとでも、持ち主は家に残り、人数は1〜8人 |
| P-002 | 持ち主でない人の操作で、家の顔ぶれは変わらない |
| P-003 | 名前が変わるのは、操作した本人の名前だけ |
<!-- spec:end -->

## 作りのメモ

- 画面: `/` 予定(上にその日の献立カード、下に週・月のカレンダー)、`/dishes` 料理の一覧(並び替え・言葉とタグの検索)、`/dishes/new` 料理の登録(共有の `?url=` もここ)、`/shopping` 買い物リスト、`/settings` 設定。下のタブは「予定 / 料理 / ＋ / 買い物 / 設定」で、真ん中の丸い「＋」を押すと料理の登録が下から出る。献立に追加するシート(時間・おすすめ・検索・並び替え・全部の料理)・記録のシート・状態のシート・日を選ぶシートも画面ではなく下から出る。今日から先の空の日を押すと、献立に追加するシートがそのまま出る。アイコンは線の SVG(`src/client/components/Icon.tsx`)で、絵文字や記号は使わない
- 前の版の URL: `/record?url=` は料理の登録へ、`/record?plan=`・`/record?date=` はトップのその日へ、`/plan` はトップへ、`/days` はトップの月の表示へ、`/shopping/new` は買い物リストへ向ける。料理の一覧の `?sort=rating` は「また食べたい」の並びとして読む
- 献立の予定は `meal_plans`。状態は `outcome`(空 = まだ決まっていない / `cooked` 予定どおり作った / `other` 別の料理を作った / `skipped` 作らなかった)で、作ったときは `cook_log_id` に記録を結ぶ(別の料理を作ったときはその料理の記録。一覧に無い名前で「料理として追加しない」なら記録なし)。記録を消すと予定は状態の無い予定に戻る。作らなかったときは別の日にずらすか、やめる(先の予定は消し、今日までの予定は「作らなかった」で残す。記録の無い状態は取り消せる)。前の日までの状態の付いていない予定(7日前まで)は、今日の献立カードの上で「昨日の〇〇はどうだった？」と聞く(`src/lib/plans.ts`)。予定は人数(`servings`、初期値は家の外していないメンバーの数)と時間のタグ(`meal_tag_id`、初期値は夕食)を持ち、献立カードは時間ごとにまとめる。回数・最後に作った日は `cook_logs` だけから数える
- タグは家ごとの `tags`(種類は反応・品目・時間。初めは「お気に入り・また食べたい・苦手・失敗」「主食・主菜・副菜・汁物・デザート」「朝食・昼食・夕食・夜食」)。反応は記録に一人ずつ(`log_reactions`、いくつでも)、品目は料理に(`dish_tags`、いくつでも)、時間は予定に1つ。足すのは反応のシート・料理の登録・献立に追加するシートから、名前は直せず、消すのは設定から(付けた記録・料理から外れ、予定の時間は空になる)。見た目は種類ごとに色とアイコンを変える
- 反応のコメントも一人ずつ(`log_comments`)。各自が入れるのは自分の端末の人の分だけで、2人とも互いのを見られる。前の版の記録のコメント(`cook_logs.comment`)は誰が書いたか持たないので、名前なしで出す。★はやめた(前の版の★は移していない)
- 並び替えの「また食べたい」は、また食べたい・お気に入りの多い順。献立に追加するシートのおすすめは、また食べたいかお気に入りが付いていて苦手が付いていない、14日以上作っていない、前後7日に予定(作らなかった・別の料理を作った予定は除く)の無い料理(`src/lib/dishes.ts`・`src/lib/plans.ts`)
- 料理の検索は、料理名・材料・メモ・コメントの言葉(空白で分けた言葉はどれも当たる)と、反応・品目のタグの絞り込み(選んだタグはどれも付いている)。ひらがなとカタカナ、全角と半角は同じ字として比べる(`src/lib/search.ts`)。検索欄に打つとタグの候補が出て、押すと絞り込みの印になる。欄の下には、よく使うタグを横に並べる
- 料理は「何人分のレシピか」(`servings`、既定は2)と、材料の JSON(`[{ name, amount, unit, note? }]`)を持つ。1行の文字は `src/lib/ingredients.ts` の `parseIngredientLine` がルールで分け(LLM は使わない)、分けられない行は名前だけで残す。料理名は任意で、空なら「名前なし」とリンクの種類で出す。名前の重複は名前のある料理どうしだけで見る(部分索引)
- 買い物リストは、今日以降の状態の決まっていない予定の材料を `予定の人数 / 料理の人数` 倍にし、名前と単位(と量の有無)が同じ物を合計した行と、手で足した品目(`shopping_items`)。予定の材料は保存せず毎回予定から計算し、印だけを「どの予定のどの材料の分か」ごとに `shopping_marks` に持つ(`src/lib/shopping.ts`)。合計した行は内訳の印がそろっていれば「買った」「家にある」になり、押すと内訳の全部に印が付く。なので一部を買ったあとに予定を足すと、足した分だけがまだ買っていない行として出る。家にある物は「家にある物」にたたむ(戻せる)。期間は今週(土曜まで)と全部を切り替えられ、買い物のタブの件数も同じ期間で数える。予定をやめる(作らなかった・別の料理を作ったときも)と、その予定の分で買ってあった物は手で足した「買った物」として残る。「買った物を消す」は手で足した物を消し、予定の分は `cleared` にして出さない。印は端末に貯めてから `POST /api/shopping/marks` で送り、サーバーは `updated_at` の新しい方を残す。印は1つの文の値が100個を超えないように分けて書く
- D1 は1つの文に渡せる値が100個までなので、複数行の insert は `chunkRows`(`src/worker/queries.ts`)で分ける。表を作り直すマイグレーションは書かない(D1 は `PRAGMA foreign_keys=OFF` が効かず、親の表を作り直すと子の行が CASCADE で消える)。列と表を足し、要らない列は `DROP COLUMN` で消す
- 2人の画面は、画面に戻ったとき(`visibilitychange`・`focus`)と開き直したときに読み直す(`src/client/sync.ts`)
- 動きは View Transitions API(`src/client/motion.ts`)。未対応のブラウザと「視差効果を減らす」の端末では動かさずに切り替える

- 家のデータに触る API は `requireSession`(`src/worker/session.ts`)を通し、Cookie の端末の家の行だけを扱う。他の家の料理・記録・写真の id を渡されたら「無い」と同じ 404 を返す。入力の検証は API の境界(`jsonBody`・`photoForm` などの validator)で行い、中では検証済みの値だけを扱う
- Hono の子のアプリの `use()` は付けた prefix の下にしか効かないので、`src/worker/index.ts` では prefix を重ねずに並べる
- 招待の消費・新しい人の追加・セッション作成は1つのバッチ(`batchSql`)で書き、途中で弾かれたら招待は使われないまま残る
- 参考リンクの種類判定と正規化は `src/lib/link.ts` の表(registry)にまとめてある。種類を足すときはこの表に1行足す
- 写真は `POST /api/logs/:id/photo`(記録の写真)と `POST /api/dishes/:id/photo`(料理の写真。まだ作っていない料理にも出す)に multipart の `photo` と `thumb` で付け・差し替え、`DELETE` で外す。差し替えるとキーの乱数が変わるので、配信の URL も変わる。前の写真は R2 から消し、料理を消すと記録と料理の写真を R2 から消す。curl で試すときは `-F photo=@full.jpg -F thumb=@thumb.jpg` で POST する
- 料理に出す写真は「作った記録の一番新しい写真 > 料理の写真 > 頭文字」(`dishStats.photoKey`、`src/worker/queries.ts`)
- 料理の登録・編集でリンクを入れると、Worker がそのページを取りに行き(`POST /api/import`)、schema.org の Recipe(JSON-LD)があれば料理名・何人分・材料・代表の画像を空の欄にだけ入れる(`src/lib/recipe-import.ts`)。画像は `POST /api/import/image` で中身を受け取り、ほかの写真と同じくブラウザで縮小して料理の写真にする。取りに行くのは http(s) の既定のポートで名前で引ける公開のホストだけ(IP アドレスを直に書いたもの・localhost・社内向けの名前は断り、転送先も同じく確かめる)、2MB(画像は5MB)・5秒まで。Recipe の無いページ・取れないサイトは何もしない
- 材料の名前を打つと、その家で前に使った材料の名前と単位を候補に出す(`GET /api/dishes/ingredients`、`src/lib/ingredient-catalog.ts`)。押すと名前と単位が表に入り、量の欄へ移る
- 記録の「作った人」は `cook_log_cooks`(0人でもよい)。一覧は `?cook=<memberId>` でその人が作った記録のある料理に絞れる
- メンバーは「外す」と記録のシートの作った人の行から消えるが、過去の反応・コメント・作った人には名前で残る。`members.sort_order` は前の版の並び替えの名残で、使っていない
- 削除の確認は画面内の2段階ボタン(`ConfirmButton`)。確定は出てから400ms押せず、行の右端に置けば1回目を押した位置には「やめる」が来る
- ホーム画面のアイコンは `node scripts/make-icons.ts` で作り直せる
