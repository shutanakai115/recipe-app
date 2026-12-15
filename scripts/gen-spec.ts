import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const OUT = 'SPEC.md'
const CALL = /^\s*(?:test|it)\b[\w.]*\(/
const ID = /^\s*test\(\s*(?<q>['"`])(?<id>[BP]-\d{3}): (?<text>.+?)\k<q>/

function table(file: string): string {
  const rows: string[] = []
  const seen = new Set<string>()
  readFileSync(`src/lib/${file}`, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      if (!CALL.test(line)) return
      const at = `src/lib/${file}:${i + 1}`
      const { id, text } = ID.exec(line)?.groups ?? {}
      if (!id || !text) throw new Error(`${at}: test の名前が「B-001: 」か「P-001: 」で始まっていない(表から抜ける)`)
      if (text.includes('${')) throw new Error(`${at}: ${id} の名前に \${ がある(そのまま表に出る)`)
      if (seen.has(id)) throw new Error(`${at}: ${id} が2回ある`)
      seen.add(id)
      rows.push(`| ${id} | ${text.replaceAll('|', '\\|')} |`)
    })
  return [`## \`src/lib/${file}\``, '', '| ID | 決まり |', '|---|---|', ...rows].join('\n')
}

const files = readdirSync('src/lib')
  .filter((name) => name.endsWith('.spec.test.ts'))
  .sort()
const next = [
  '# 決まり',
  '',
  '`pnpm spec:doc` が作る。手で直さない。',
  '',
  '画面や DB に触れない決まりは `src/lib` の純粋な関数に置き、`src/lib/*.spec.test.ts` に ID つきのテストで書く。B は1つの振る舞い、P は fast-check で乱数の入力を試す性質。表の文はテストの名前そのまま。',
  '',
  files.map(table).join('\n\n'),
  '',
].join('\n')

if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== next) {
    console.error(`${OUT} が古い。pnpm spec:doc で作り直す`)
    process.exit(1)
  }
} else {
  writeFileSync(OUT, next)
}
