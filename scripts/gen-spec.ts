// README の「決まり」の表を src/lib/*.spec.test.ts の B・P の ID から作り直す。
//   node scripts/gen-spec.ts          README を書き直す
//   node scripts/gen-spec.ts --check  README が古ければ 1 で終わる
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const START = '<!-- spec:start -->'
const END = '<!-- spec:end -->'
const ID = /^\s*test\(\s*(?<q>['"`])(?<id>[BP]-\d{3}): (?<text>.+?)\k<q>/

function table(file: string): string {
  const rows: string[] = []
  const seen = new Set<string>()
  readFileSync(`src/lib/${file}`, 'utf8')
    .split('\n')
    .forEach((line) => {
      const { id, text } = ID.exec(line)?.groups ?? {}
      if (!id || !text) return
      if (seen.has(id)) throw new Error(`${file}: ${id} が2回ある`)
      seen.add(id)
      rows.push(`| ${id} | ${text.replaceAll('|', '\\|')} |`)
    })
  return [`### \`src/lib/${file}\``, '', '| ID | 決まり |', '|---|---|', ...rows].join('\n')
}

const files = readdirSync('src/lib')
  .filter((name) => name.endsWith('.spec.test.ts'))
  .sort()
const body = files.map(table).join('\n\n')

const readme = readFileSync('README.md', 'utf8')
const start = readme.indexOf(START)
const end = readme.indexOf(END)
if (start < 0 || end < start) throw new Error(`README.md に ${START} と ${END} が無い`)
const next = `${readme.slice(0, start + START.length)}\n${body}\n${readme.slice(end)}`

if (process.argv.includes('--check')) {
  if (next !== readme) {
    console.error('README.md の決まりの表が古い。pnpm spec:doc で作り直す')
    process.exit(1)
  }
} else {
  writeFileSync('README.md', next)
}
