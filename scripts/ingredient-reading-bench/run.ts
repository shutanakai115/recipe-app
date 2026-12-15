// 材料の入力欄の文を LLM で分ける精度比べ。Workers AI のモデルとルールのパーサーを、cases.ts の正解の表で採点する。
// 使い方: CF_ACCOUNT_ID=... CF_API_TOKEN=$(pnpm exec wrangler auth token) node scripts/ingredient-reading-bench/run.ts [モデルの一部の名前...] [--reps 2] [--out result.json]
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { type Ingredient, normalizeUnit, parseIngredientText } from '../../src/lib/ingredients.ts'
import { readExtracted } from '../../src/lib/ingredient-reading.ts'
import { INGREDIENT_READING_PROMPT, INGREDIENT_READING_SCHEMA } from '../../src/worker/ingredient-model.ts'
import { type BenchCase, CASES, type Expected } from './cases.ts'

// 1000 Neuron = 0.011 USD(Workers AI の料金表)
const USD_PER_NEURON = 0.011 / 1000

type Model = {
  id: string
  // 100万トークンあたりの USD(models/search の price)
  inputUsd: number
  outputUsd: number
  // 推論を止める・JSON に縛るなど、モデルごとに足す引数
  extra?: Record<string, unknown>
  kind?: 'chat' | 'clairic'
}

const NO_THINK = { chat_template_kwargs: { enable_thinking: false } }
const JSON_SCHEMA = {
  response_format: { type: 'json_schema', json_schema: { name: 'ingredients', schema: INGREDIENT_READING_SCHEMA } },
}

export const MODELS: Model[] = [
  { id: '@cf/zai-org/glm-4.7-flash', inputUsd: 0.0605, outputUsd: 0.4, extra: { ...NO_THINK, ...JSON_SCHEMA } },
  { id: '@cf/google/gemma-4-26b-a4b-it', inputUsd: 0.1, outputUsd: 0.3, extra: { ...JSON_SCHEMA } },
  { id: '@cf/qwen/qwen3.8-27b', inputUsd: 0.45, outputUsd: 3.2, extra: { ...NO_THINK, ...JSON_SCHEMA } },
  { id: '@cf/openai/gpt-oss-20b', inputUsd: 0.2, outputUsd: 0.3, extra: { reasoning_effort: 'low', ...JSON_SCHEMA } },
  { id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast', inputUsd: 0.293, outputUsd: 2.253, extra: { ...JSON_SCHEMA } },
  { id: '@cf/meta/llama-4-scout-17b-16e-instruct', inputUsd: 0.27, outputUsd: 0.85, extra: { ...JSON_SCHEMA } },
  { id: '@cf/mistralai/mistral-small-3.1-24b-instruct', inputUsd: 0.351, outputUsd: 0.555, extra: { ...JSON_SCHEMA } },
  { id: '@cf/cloudflare/clairic-flash', inputUsd: 0.1, outputUsd: 0, kind: 'clairic' },
]

type Call = { ingredients: Ingredient[] | null; ms: number; inputTokens: number; outputTokens: number; error?: string; raw?: string }

const env = (key: string) => {
  const v = process.env[key]
  if (!v) throw new Error(`${key} がありません`)
  return v
}

async function post(path: string, body: unknown): Promise<{ status: number; json: any }> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env('CF_ACCOUNT_ID')}/ai/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('CF_API_TOKEN')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, json: await res.json().catch(() => null) }
}

async function callChat(model: Model, text: string): Promise<Call> {
  const started = performance.now()
  const { status, json } = await post('v1/chat/completions', {
    model: model.id,
    messages: [
      { role: 'system', content: INGREDIENT_READING_PROMPT },
      { role: 'user', content: text },
    ],
    max_tokens: 1500,
    temperature: 0,
    ...model.extra,
  })
  const ms = performance.now() - started
  const content = json?.choices?.[0]?.message?.content
  const usage = json?.usage ?? {}
  return {
    ingredients: content == null ? null : readExtracted(content),
    ms,
    inputTokens: usage.prompt_tokens ?? 0,
    outputTokens: usage.completion_tokens ?? 0,
    raw: typeof content === 'string' ? content.slice(0, 2000) : JSON.stringify(json).slice(0, 600),
    ...(status === 200 ? {} : { error: `HTTP ${status}` }),
  }
}

// Clairic は指示文でなく、取り出す欄の型を渡す
async function callClairic(model: Model, text: string): Promise<Call> {
  const started = performance.now()
  const { status, json } = await post(`run/${model.id}`, {
    state: text,
    fields: {
      ingredients: {
        type: 'list',
        instructions: '書いてある料理の材料すべて。1つの材料が1項目。見出し・作り方・感想は入れない',
        items: {
          type: 'object',
          properties: {
            name: { type: 'text', instructions: '材料名' },
            amount: { type: 'number', instructions: '量の数。分数は小数、幅は多い方。数で無ければ null' },
            unit: { type: 'text', instructions: '単位(大さじ・g・個など)。量が「適量」「少々」ならその語' },
          },
        },
      },
    },
  })
  const ms = performance.now() - started
  const answer = json?.result?.answers?.ingredients
  const usage = json?.result?.usage ?? {}
  return {
    ingredients: answer?.value == null ? (answer ? [] : null) : readExtracted(answer.value),
    ms,
    inputTokens: usage.prompt_tokens ?? usage.input_tokens ?? 0,
    outputTokens: usage.completion_tokens ?? answer?.tokens ?? 0,
    raw: JSON.stringify(json?.result ?? json).slice(0, 2000),
    ...(status === 200 ? {} : { error: `HTTP ${status}` }),
  }
}

// 名前の見比べ。絵文字・頭の印・かっこ書き・空白の違いは同じとみなす
export function nameKey(name: string): string {
  return name
    .normalize('NFKC')
    .replace(/\p{Extended_Pictographic}|️/gu, '')
    .replace(/\([^()]*\)/g, '')
    .replace(/^[・●■✔︎\-*]+/, '')
    .replace(/[\s・]/g, '')
}

const sameAmount = (a: number | null, b: number | null) =>
  a === null || b === null ? a === b : Math.abs(a - b) < 0.01

export type Score = { expected: number; nameHits: number; fullHits: number; extra: number; misses: string[] }

export function score(c: BenchCase, got: Ingredient[] | null): Score {
  const rows = got ?? []
  const used = new Set<number>()
  let nameHits = 0
  let fullHits = 0
  const misses: string[] = []
  for (const e of c.expected) {
    const keys = [e.name, ...(e.alt ?? [])].map(nameKey)
    const index = rows.findIndex((r, i) => !used.has(i) && keys.includes(nameKey(r.name)))
    if (index < 0) {
      misses.push(`${e.name}: 無い`)
      continue
    }
    used.add(index)
    nameHits++
    const r = rows[index]!
    const ok = e.amounts.some(([amount, unit]) => sameAmount(r.amount, amount) && normalizeUnit(r.unit) === normalizeUnit(unit))
    if (ok) fullHits++
    else misses.push(`${e.name}: ${r.amount ?? '—'} ${r.unit ?? '—'}`)
  }
  const extra = rows.length - used.size
  if (extra > 0) misses.push(`余計: ${rows.filter((_, i) => !used.has(i)).map((r) => r.name).join('、')}`)
  return { expected: c.expected.length, nameHits, fullHits, extra, misses }
}

const neurons = (m: Model, call: Call) =>
  (call.inputTokens * m.inputUsd + call.outputTokens * m.outputUsd) / 1_000_000 / USD_PER_NEURON

type Row = { model: string; caseId: string; rep: number; score: Score; ms: number; neurons: number; error?: string; raw?: string }

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { reps: { type: 'string', default: '1' }, out: { type: 'string' }, cases: { type: 'string' } },
  })
  const reps = Number(values.reps)
  const cases = values.cases ? CASES.filter((c) => values.cases!.split(',').includes(c.id)) : CASES
  const models = positionals.length ? MODELS.filter((m) => positionals.some((p) => m.id.includes(p))) : MODELS
  const rows: Row[] = []

  if (positionals.length === 0 || positionals.includes('rules')) {
    for (const c of cases) rows.push({ model: 'ルールのパーサー', caseId: c.id, rep: 0, score: score(c, parseIngredientText(c.text)), ms: 0, neurons: 0 })
  }
  for (const m of models) {
    for (let rep = 0; rep < reps; rep++) {
      // 1モデルの中は順に呼ぶ(時間を並行の待ちで濁さないため)
      for (const c of cases) {
        const call = m.kind === 'clairic' ? await callClairic(m, c.text) : await callChat(m, c.text)
        const error = call.error ?? (call.ingredients === null ? '読めない返事' : undefined)
        rows.push({ model: m.id, caseId: c.id, rep, score: score(c, call.ingredients), ms: call.ms, neurons: neurons(m, call), raw: call.raw, ...(error ? { error } : {}) })
        process.stderr.write(`${m.id} ${c.id} ${Math.round(call.ms)}ms ${error ?? ''}\n`)
      }
    }
  }
  if (values.out) writeFileSync(values.out, JSON.stringify(rows, null, 2))
  summarize(rows)
}

function summarize(rows: Row[]) {
  const byModel = Map.groupBy(rows, (r) => r.model)
  console.log('| モデル | 行の正解率 | 名前だけ合った | 余計な行 | 全行正解の件数 | 読めない返事 | Neuron/回 | 時間/回 (中央値) |')
  console.log('|---|---|---|---|---|---|---|---|')
  for (const [model, list] of byModel) {
    const expected = list.reduce((s, r) => s + r.score.expected, 0)
    const full = list.reduce((s, r) => s + r.score.fullHits, 0)
    const names = list.reduce((s, r) => s + r.score.nameHits, 0)
    const extra = list.reduce((s, r) => s + r.score.extra, 0)
    const perfect = list.filter((r) => r.score.fullHits === r.score.expected && r.score.extra === 0).length
    const errors = list.filter((r) => r.error).length
    const ms = list.map((r) => r.ms).sort((a, b) => a - b)
    const median = ms[Math.floor(ms.length / 2)] ?? 0
    const avgNeurons = list.reduce((s, r) => s + r.neurons, 0) / list.length
    console.log(
      `| ${model} | ${((full / expected) * 100).toFixed(0)}% (${full}/${expected}) | ${names} | ${extra} | ${perfect}/${list.length} | ${errors} | ${avgNeurons.toFixed(1)} | ${(median / 1000).toFixed(2)}s |`,
    )
  }
}

if (import.meta.main) await main()
