---
paths:
  - "src/db/**"
  - "src/worker/**"
  - "drizzle/**"
---

# D1 と Hono

- マイグレーションは、表と列を足すか、`DROP COLUMN` で消す形にする。`pnpm db:generate` が表を作り直す SQL(`__new_…` を作って `DROP TABLE`)を出したら、スキーマの変え方を直す。D1 では `PRAGMA foreign_keys=OFF` が効かず、親の表を `DROP` すると子の行がエラーも出さずに CASCADE で消える。
- マイグレーションを足したら `pnpm db:check-migration` を流す。CI では流れず、main に入ると本番の D1 にそのまま流れる。
- D1 は1つの文に渡せる値が100個まで。複数行の insert は `chunkRows`(`src/worker/queries.ts`)で分ける。
- ログインの確認は親の `index.ts` ではなく、子のアプリごとの `.use(requireSession)` でしている。Hono の `use()` は付けた prefix の下だけに効くので、子のアプリを足すときは自分で付ける。逆に `/api` のような広い prefix に付けると、ログイン前に使う `/api/join` まで止まる。
