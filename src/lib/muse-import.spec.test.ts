import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { type DishDraft, EMPTY_DRAFT, type RegisteredDish } from './dish-draft'
import type { DishInput } from './dishes'
import type { MuseRow } from './muse-csv'
import {
  BULK_IMPORT_BELOW,
  IMPORT_CHUNK,
  type ImportItem,
  allChecked,
  chunk,
  groupByCourse,
  importRequest,
  notYetSaved,
  offersBulkImport,
  parseDishImport,
  planImport,
  setChecks,
  startChecks,
  toImport,
} from './muse-import'

const REEL = 'https://www.instagram.com/reel/TEST1/'
const OTHER = 'https://www.instagram.com/reel/TEST2/'

const row = (name: string | null, referenceUrl: string | null, author: string | null = null, draft: Partial<DishDraft> = {}): MuseRow => ({
  draft: { ...EMPTY_DRAFT, name, referenceUrl, ...draft },
  author,
})
const dish = (name: string, referenceUrl: string | null, id = name): RegisteredDish => ({ id, name, referenceUrl })
const statuses = (items: ImportItem[]) => items.map((item) => item.status)
const names = (items: ImportItem[]) => items.map((item) => (item.status.kind === 'new' ? item.status.name : item.status.kind))

const input = (name: string, referenceUrl: string | null = null): DishInput => ({
  name,
  referenceUrl,
  servings: 2,
  ingredients: [],
  memo: null,
  tagIds: [],
})

describe('振る舞い(B)', () => {
  test('B-001: 同じリンクで同じ名前の料理が家にあれば「登録済み」になり、取り込めない', () => {
    const items = planImport([row('鶏むねのレモン蒸し', REEL)], [dish('鶏むねのレモン蒸し', REEL)])
    expect(statuses(items)).toEqual([{ kind: 'registered' }])
    expect(startChecks(items)).toEqual(new Set())
  })

  test('B-002: 前の取り込みで「名前（…）」にした料理も、同じリンクなら登録済み', () => {
    const existing = [dish('親子丼（@cook.hanako）', REEL), dish('牛丼（2）', OTHER)]
    expect(names(planImport([row('親子丼', REEL), row('牛丼', OTHER)], existing))).toEqual(['registered', 'registered'])
    expect(names(planImport([row('親子丼', REEL)], [dish('親子丼（@a）風サラダ', REEL)]))).toEqual(['親子丼'])
  })

  test('B-003: 同じリンクでも名前が違えば、別の料理として取り込む(1つの投稿から何品も出る)', () => {
    const items = planImport([row('ねぎ塩だれ', REEL)], [dish('鶏むねのレモン蒸し', REEL)])
    expect(statuses(items)).toEqual([{ kind: 'new', name: 'ねぎ塩だれ' }])
  })

  test('B-004: 同じ名前の別の料理(リンクが違う)が家にあれば、名前に「（@投稿者）」を付けて取り込む', () => {
    expect(names(planImport([row('親子丼', REEL, 'cook.hanako')], [dish('親子丼', OTHER)]))).toEqual(['親子丼（@cook.hanako）'])
  })

  test('B-005: 投稿者が無いときや「（@投稿者）」も使われているときは、「（2）」「（3）」と番号を付ける', () => {
    expect(names(planImport([row('親子丼', REEL)], [dish('親子丼', null)]))).toEqual(['親子丼（2）'])
    const taken = [dish('親子丼', null), dish('親子丼（@a）', null), dish('親子丼（2）', null)]
    expect(names(planImport([row('親子丼', REEL, 'a')], taken))).toEqual(['親子丼（3）'])
  })

  test('B-006: この取り込みの前の行と名前がかぶるときも、あとの行の名前を付け直す', () => {
    const items = planImport([row('親子丼', REEL, 'a'), row('親子丼', OTHER, 'b'), row('親子丼', null)], [])
    expect(names(items)).toEqual(['親子丼', '親子丼（@b）', '親子丼（2）'])
  })

  test('B-007: CSV の中で同じリンクと名前の行がくり返されたら、2つ目からは取り込めない', () => {
    const items = planImport([row('親子丼', REEL), row('親子丼', `${REEL}?igsh=abc`), row('ねぎ塩だれ', REEL)], [])
    expect(statuses(items)).toEqual([{ kind: 'new', name: '親子丼' }, { kind: 'repeat' }, { kind: 'new', name: 'ねぎ塩だれ' }])
    expect(startChecks(items)).toEqual(new Set([0, 2]))
  })

  test('B-008: 名前を付け足すと100文字を超えるときは、元の名前の後ろを削って100文字に収める', () => {
    const long = 'あ'.repeat(100)
    const [item] = planImport([row(long, REEL, 'a')], [dish(long, OTHER)])
    expect(item!.status).toEqual({ kind: 'new', name: `${'あ'.repeat(96)}（@a）` })
  })

  test('B-009: 削って付け直した名前の料理も、同じリンクなら次の取り込みで登録済み', () => {
    const long = 'あ'.repeat(100)
    expect(names(planImport([row(long, REEL)], [dish(`${'あ'.repeat(97)}（2）`, REEL)]))).toEqual(['registered'])
    expect(names(planImport([row(`${'あ'.repeat(98)}い`, REEL)], [dish(`${'あ'.repeat(96)}（い）`, REEL)]))).toEqual([
      `${'あ'.repeat(98)}い`,
    ])
  })

  test('B-010: 投稿者の名前が30文字を超えるときは、30文字までを名前に付ける', () => {
    const author = `${'a'.repeat(30)}bbb`
    expect(names(planImport([row('親子丼', REEL, author)], [dish('親子丼', OTHER)]))).toEqual([`親子丼（@${'a'.repeat(30)}）`])
  })

  test('B-011: リンクの無い行は、リンクの無い同じ名前の料理が家にあれば登録済み', () => {
    expect(names(planImport([row('親子丼', null)], [dish('親子丼', null)]))).toEqual(['registered'])
    expect(names(planImport([row('親子丼', null)], [dish('親子丼', REEL)]))).toEqual(['親子丼（2）'])
  })

  test('B-012: 料理名の無い行は、同じリンクの料理が家にあれば登録済み。無ければ名前なしで取り込む', () => {
    expect(names(planImport([row(null, REEL)], [dish('鶏むねのレモン蒸し', REEL)]))).toEqual(['registered'])
    expect(names(planImport([row(null, REEL), row(null, OTHER)], [dish('', null)]))).toEqual(['', ''])
  })

  test('B-013: 家に名前なしで登録した同じリンクの料理は、名前のある行と同じ料理とはみなさない', () => {
    expect(names(planImport([row('親子丼', REEL)], [dish('', REEL)]))).toEqual(['親子丼'])
  })

  test('B-014: 比べるときは、リンクの追跡用の値と、名前の空白の違いを見ない', () => {
    const existing = [dish('鶏むねの  レモン蒸し', `${REEL}?utm_source=ig`)]
    expect(names(planImport([row(' 鶏むねの レモン蒸し ', `${REEL}?igsh=x`)], existing))).toEqual(['registered'])
    expect(names(planImport([row(' 鶏むねの レモン蒸し ', OTHER)], existing))).toEqual(['鶏むねの レモン蒸し（2）'])
  })

  test('B-015: 一覧は家の品目の順に並べ、2つの品目の料理は最初の品目にだけ出し、品目の無い料理は最後にまとめる', () => {
    const items = planImport(
      [
        row('焼きおにぎり', null, null, { tagIds: ['t-side', 't-staple'] }),
        row('冷ややっこ', null, null, { tagIds: ['t-side'] }),
        row('謎のソース', null, null, { tagIds: ['t-gone'] }),
        row('オムライス', null, null, { tagIds: ['t-staple', 't-main'] }),
      ],
      [],
    )
    expect(groupByCourse(items, ['t-staple', 't-main', 't-side']).map((g) => [g.tagId, g.items.map((i) => i.at)])).toEqual([
      ['t-staple', [3]],
      ['t-side', [0, 1]],
      [null, [2]],
    ])
  })

  test('B-016: 初めは、取り込める料理の全部に印が付いている', () => {
    const items = planImport(
      [row('親子丼', REEL, null, { memo: '【取り込みメモ】\n・レシピではない可能性' }), row('牛丼', OTHER), row('親子丼', REEL)],
      [dish('牛丼', OTHER)],
    )
    expect(startChecks(items)).toEqual(new Set([0]))
  })

  test('B-017: 品目ごとの「全部外す」「全部付ける」は、その品目の取り込める料理の印だけを変える', () => {
    const items = planImport([row('親子丼', REEL), row('牛丼', OTHER), row('かつ丼', null), row('天丼', null)], [dish('牛丼', OTHER)])
    const group = items.slice(0, 3)
    const checked = startChecks(items)
    expect(allChecked(group, checked)).toBe(true)
    const off = setChecks(group, checked, false)
    expect(off).toEqual(new Set([3]))
    expect(allChecked(group, off)).toBe(false)
    expect(setChecks(group, off, true)).toEqual(new Set([0, 2, 3]))
    expect(allChecked(group, new Set([0]))).toBe(false)
  })

  test('B-018: 登録済みの料理しか無い品目は、「全部付ける」でも印が付かない', () => {
    const items = planImport([row('牛丼', OTHER)], [dish('牛丼', OTHER)])
    expect(allChecked(items, new Set())).toBe(false)
    expect(setChecks(items, new Set(), true)).toEqual(new Set())
  })

  test('B-019: 取り込むのは、印の付いた新しい料理だけで、一覧に出た名前で送る', () => {
    const items = planImport(
      [
        row('親子丼', REEL, 'a', { tagIds: ['t-main'], servings: 3, memo: 'メモ', ingredients: [{ name: '卵', amount: 2, unit: '個' }] }),
        row('牛丼', OTHER),
        row('かつ丼', null),
      ],
      [dish('親子丼', null), dish('牛丼', OTHER)],
    )
    const chosen = toImport(items, new Set([0, 1]))
    expect(chosen.map(importRequest)).toEqual([
      {
        name: '親子丼（@a）',
        referenceUrl: REEL,
        servings: 3,
        ingredients: [{ name: '卵', amount: 2, unit: '個' }],
        memo: 'メモ',
        tagIds: ['t-main'],
      },
    ])
  })

  test('B-020: 人数の分からない料理は、人数を送らない(家の決まりの人数になる)', () => {
    const [item] = planImport([row(null, REEL)], [])
    expect(importRequest(item!)).toEqual({ name: '', referenceUrl: REEL, ingredients: [], memo: '', tagIds: [] })
    expect(importRequest({ ...item!, status: { kind: 'registered' } }).name).toBe('')
  })

  test('B-021: 取り込みは50件ずつに分けて送る', () => {
    const list = Array.from({ length: 120 }, (_, i) => i)
    expect(chunk(list, IMPORT_CHUNK).map((part) => part.length)).toEqual([50, 50, 20])
    expect(chunk([], IMPORT_CHUNK)).toEqual([])
  })

  test('B-022: サーバーは1回に50件までを受け取り、読めない料理があれば何件目かを言って全部断る', () => {
    expect(parseDishImport({ dishes: [{ name: '親子丼' }, { name: ' 牛丼 ', referenceUrl: OTHER }] })).toEqual({
      ok: true,
      value: [input('親子丼'), input('牛丼', OTHER)],
    })
    expect(parseDishImport({ dishes: [{ name: '親子丼' }, { name: '' }] })).toEqual({
      ok: false,
      error: '2件目: 料理名かリンクを入れてください',
    })
    expect(parseDishImport({ dishes: Array.from({ length: IMPORT_CHUNK + 1 }, (_, i) => ({ name: `料理${i}` })) })).toEqual({
      ok: false,
      error: '一度に取り込めるのは50件までです',
    })
    expect(parseDishImport({ dishes: Array.from({ length: IMPORT_CHUNK }, (_, i) => ({ name: `料理${i}` })) }).ok).toBe(true)
    expect(parseDishImport({ dishes: [] })).toEqual({ ok: false, error: '取り込む料理がありません' })
    expect(parseDishImport(null)).toEqual({ ok: false, error: '取り込む料理がありません' })
    expect(parseDishImport({ dishes: '親子丼' })).toMatchObject({ ok: false })
  })

  test('B-023: 同じ料理を送り直しても、もうある名前と、名前なしで同じリンクの料理は入れ直さない', () => {
    const sent = [input('親子丼'), input('牛丼'), input('', REEL), input('', OTHER), input('牛丼'), input('', OTHER)]
    const saved = [
      { name: '親子丼', referenceUrl: null },
      { name: '', referenceUrl: REEL },
    ]
    expect(notYetSaved(sent, saved)).toEqual([input('牛丼'), input('', OTHER)])
  })

  test('B-024: 料理が10件より少ない家では、料理の一覧にもまとめて取り込む入口を出す', () => {
    expect(offersBulkImport(BULK_IMPORT_BELOW - 1)).toBe(true)
    expect(offersBulkImport(BULK_IMPORT_BELOW)).toBe(false)
    expect(BULK_IMPORT_BELOW).toBe(10)
  })
})

const LINKS = [null, REEL, `${REEL}?igsh=x`, OTHER, 'https://cookpad.com/jp/recipes/1']
const NAMES = ['親子丼', ' 親子丼 ', '親子丼（@a）', '親子丼（2）', '牛丼', 'あ'.repeat(100), `${'あ'.repeat(99)}い`, null]
const link = fc.constantFrom(...LINKS)
const museRow = fc.record({
  name: fc.constantFrom(...NAMES),
  link,
  author: fc.constantFrom(null, 'a', 'b', 'x'.repeat(40)),
  tagIds: fc.subarray(['t1', 't2', 't3']),
})
const rowsArb = fc.array(museRow, { maxLength: 12 }).map((list) =>
  list.filter((r) => r.name || r.link).map((r) => row(r.name, r.link, r.author, { tagIds: r.tagIds })),
)
const existingArb = fc
  .array(fc.record({ name: fc.constantFrom('', ...NAMES.filter((n): n is string => n !== null)), link }), { maxLength: 8 })
  .map((list) => list.map((d, i) => dish(d.name.trim(), d.link, `d${i}`)))
  .map((list) => list.filter((d, i) => !d.name || list.findIndex((o) => o.name === d.name) === i))

const imported = (items: ImportItem[], existing: RegisteredDish[]): RegisteredDish[] => [
  ...existing,
  ...items.flatMap((item) =>
    item.status.kind === 'new' ? [dish(item.status.name, item.draft.referenceUrl, `new${item.at}`)] : [],
  ),
]

const run = { seed: 20261216, numRuns: 500 }

describe('プロパティ(P)', () => {
  test('P-001: 取り込む料理の名前は、空でなければほかの取り込む料理とも家の料理ともかぶらず、100文字まで', () => {
    fc.assert(
      fc.property(rowsArb, existingArb, (rows, existing) => {
        const finals = planImport(rows, existing).flatMap((item) => (item.status.kind === 'new' && item.status.name ? [item.status.name] : []))
        expect(new Set(finals).size).toBe(finals.length)
        for (const name of finals) {
          expect(existing.map((d) => d.name)).not.toContain(name)
          expect(name.length).toBeLessThanOrEqual(100)
        }
      }),
      run,
    )
  })

  test('P-002: どう印を付け外ししても、登録済みとくり返しの行は取り込まれない', () => {
    const step = fc.record({ from: fc.nat(12), to: fc.nat(12), on: fc.boolean() })
    fc.assert(
      fc.property(rowsArb, existingArb, fc.array(step, { maxLength: 10 }), (rows, existing, steps) => {
        const items = planImport(rows, existing)
        let checked = startChecks(items)
        for (const s of steps) checked = setChecks(items.slice(s.from, s.from + s.to), checked, s.on)
        expect(toImport(items, checked).every((item) => item.status.kind === 'new')).toBe(true)
        expect([...checked].every((at) => items[at]?.status.kind === 'new')).toBe(true)
      }),
      run,
    )
  })

  test('P-003: 取り込んだあとにもう一度同じ CSV を読むと、どの行も登録済みになる', () => {
    fc.assert(
      fc.property(rowsArb, existingArb, (rows, existing) => {
        const after = imported(planImport(rows, existing), existing)
        expect(planImport(rows, after).every((item) => item.status.kind === 'registered')).toBe(true)
      }),
      run,
    )
  })

  test('P-004: 1件は1つの品目にだけ出て、どの料理も一覧から消えない', () => {
    fc.assert(
      fc.property(rowsArb, fc.subarray(['t1', 't2', 't3']), (rows, courseIds) => {
        const items = planImport(rows, [])
        const shown = groupByCourse(items, courseIds).flatMap((g) => g.items.map((i) => i.at))
        expect(shown.toSorted((a, b) => a - b)).toEqual(items.map((i) => i.at))
      }),
      run,
    )
  })

  test('P-005: 50件ずつに分けても、並びも数も変わらない', () => {
    fc.assert(
      fc.property(fc.array(fc.nat(), { maxLength: 200 }), fc.integer({ min: 1, max: 60 }), (list, size) => {
        const parts = chunk(list, size)
        expect(parts.flat()).toEqual(list)
        expect(parts.every((part) => part.length >= 1 && part.length <= size)).toBe(true)
      }),
      run,
    )
  })
})
