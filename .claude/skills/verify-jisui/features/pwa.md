# PWA(オフラインと更新)

ホーム画面に追加したアプリは、電波が無くても前に開いた画面を出し、新しい版が出ると画面下の帯で知らせる。Service Worker はビルドしたものにだけあり、`pnpm dev` には無い。

## Sub-features

- `pwa-offline`: 前に開いた画面が前回の内容で出て、上に「オフラインです。…」の帯が出る。
- `pwa-offline-send`: 記録や料理を保存しようとすると「オフラインなので送れませんでした。…」が出る。買い物リストの印だけは端末に貯め、つながったら送る。
- `pwa-update`: 新しい版を配ったあとに読み直すと「新しい版があります」と「更新」が出る。

## How to get to it (user POV)

- アプリを何度か開いたあと、電波の無いところで開く。
- 新しい版が出たあとにアプリを開き直す。

## Driving it with e2e MCP

e2e の MCP は `e2e.config.ts` の `vite dev` を立てるので、ここは歩けない。`pnpm preview` を Chrome で開いて確かめる。

Preconditions: `pnpm build` のあと `CI=true pnpm preview --host 127.0.0.1 --port <空いているポート> --strictPort`。`node <base>/scripts/invite.ts` の招待で入ってある。

- **用意**: DevTools の Application で Service Worker が activated になるのを待ち、1回読み直す。そのあと `/dishes` を開く。
- **オフライン**: Network を Offline にして `/dishes` を読み直す。一覧と「オフラインです」の帯が出る。
- **送れない**: Offline のまま `/dishes/new` を開き、「料理名」に打って「登録する」を押す。「オフラインなので送れませんでした」が出る。
- **更新**: Offline を外し、画面の文字を1か所変えて `pnpm build` し、preview を立て直してから読み直す。「新しい版があります」が出て、「更新」を押すと消える。変えた文字は戻す。

## Gotchas

- 最初の読み込みは Service Worker を通らず、`/api/*` も写真も貯まらない。読み直す前に Offline にすると、画面の中身が出ない。
- preview は起動したときのビルドを配り続ける。立て直さないと更新の帯は出ない。
