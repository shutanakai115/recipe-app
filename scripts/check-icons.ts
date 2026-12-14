// 画面の文字に、絵文字や記号をアイコン代わりに使っていないかを見る。アイコンは src/client/components/Icon.tsx の線の SVG を使う。
//   node scripts/check-icons.ts
// 見るのは画面(src/client)だけで、コメントの行は見ない。見つかったら、その行を出して 1 で終わる
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

// 絵文字・矢印・記号の図形・★・チェック・×・全角の＋・‹ ›・縦の三点
const ICONISH = /[←-⇿☀-➿⬀-⯿\u{1F000}-\u{1FFFF}‹›＋×⋮]/u

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return files(path)
    return /\.(tsx|ts)$/.test(name) && !name.endsWith('.test.ts') ? [path] : []
  })
}

const hits: string[] = []
for (const file of files('src/client')) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (/^\s*(\/\/|\{\/\*)/.test(line)) return
      if (ICONISH.test(line)) hits.push(`${file}:${i + 1}: ${line.trim()}`)
    })
}
if (hits.length > 0) {
  console.error(hits.join('\n'))
  process.exit(1)
}
console.log('アイコン代わりの絵文字・記号はありません')
