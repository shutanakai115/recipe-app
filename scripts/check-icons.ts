import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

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
