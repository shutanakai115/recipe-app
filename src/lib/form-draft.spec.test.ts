import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { DEFAULT_DISH_SERVINGS } from './dishes'
import {
  FORM_DRAFT_VERSION,
  type FormFields,
  type FormSnapshot,
  type PhotoChange,
  blankFields,
  draftOf,
  fieldsFromDish,
  isDirty,
  newDishStart,
  parseSavedFields,
} from './form-draft'
import { normalizeLink } from './link'

const POST = 'https://www.instagram.com/p/C0examplePost/'
const COOKPAD = 'https://cookpad.com/jp/recipes/00000002'
const PHOTO = { full: 'full.jpg', thumb: 'thumb.jpg' }

const typed: FormFields = {
  referenceUrl: POST,
  name: '豚こま炒め',
  tagIds: ['t-main', 't-quick'],
  servings: 3,
  servingsTouched: true,
  rows: [
    { name: '豚こま', amount: '200', unit: 'g' },
    { name: 'しょうゆ', amount: '大さじ1と', unit: '' },
  ],
  memo: '炒める',
}

const keep: PhotoChange<never> = { kind: 'keep' }
const snapshot = (fields: FormFields, photo: PhotoChange<typeof PHOTO> = keep): FormSnapshot<typeof PHOTO> => ({
  ...fields,
  photo,
})

const reopen = (fields: FormFields, photo: PhotoChange<typeof PHOTO> = keep, sharedUrl = '') => {
  const saved = draftOf(snapshot(fields, photo))
  const restored = parseSavedFields(JSON.parse(JSON.stringify(saved.fields)))
  return newDishStart(restored && { fields: restored, photo: saved.photo }, sharedUrl)
}

const dish = {
  name: '回鍋肉',
  referenceUrl: COOKPAD,
  servings: 2,
  ingredients: [{ name: 'キャベツ', amount: 0.25, unit: '個' }],
  memo: '強火で',
  tagIds: ['t-main'],
}

describe('振る舞い(B)', () => {
  test('B-001: 打ちかけの新しい料理は、開き直すと打ったとおりに戻る(量の欄の打ちかけの文字も、人数を自分で変えたことも)', () => {
    expect(reopen(typed)).toEqual({ fields: typed, photo: null, restored: true })
  })

  test('B-002: 選んだ写真・リンクから取った写真も一緒に残り、写真を選んでいなければ写真なしで戻る', () => {
    expect(reopen(typed, { kind: 'new', photo: PHOTO }).photo).toEqual(PHOTO)
    expect(draftOf(snapshot(typed)).photo).toBeNull()
    expect(draftOf(snapshot(typed, { kind: 'remove' })).photo).toBeNull()
  })

  test('B-003: 打ちかけが無ければ空の欄から始まり、人数は2人分', () => {
    expect(newDishStart(null, '')).toEqual({
      fields: {
        referenceUrl: '',
        name: '',
        tagIds: [],
        servings: DEFAULT_DISH_SERVINGS,
        servingsTouched: false,
        rows: [],
        memo: '',
      },
      photo: null,
      restored: false,
    })
  })

  test('B-004: 共有から開いたリンクが打ちかけのリンクと同じなら、打ちかけのまま戻る(追跡用の ?igsh= などの違いは同じとみなす)', () => {
    expect(reopen(typed, keep, `${POST}?igsh=abc&utm_source=ig`)).toEqual({ fields: typed, photo: null, restored: true })
    expect(reopen({ ...typed, referenceUrl: 'あとで探す' }, keep, 'あとで探す').restored).toBe(true)
  })

  test('B-005: 共有から別のリンクを開くと、打ちかけは聞かずに捨て、そのリンクだけが入った欄から始めて読みに行く', () => {
    expect(reopen(typed, { kind: 'new', photo: PHOTO }, COOKPAD)).toEqual({
      fields: blankFields(COOKPAD),
      photo: null,
      restored: false,
    })
    expect(newDishStart(null, COOKPAD)).toEqual({ fields: blankFields(COOKPAD), photo: null, restored: false })
    expect(reopen({ ...typed, referenceUrl: 'あとで探す' }, keep, 'べつのメモ').restored).toBe(false)
  })

  test('B-006: 残した形が読めないとき・前の版の形のときは捨てて、空の欄から始まる', () => {
    const good = { ...typed, version: FORM_DRAFT_VERSION }
    const row = typed.rows[0]!
    const broken: unknown[] = [
      null,
      undefined,
      'x',
      { ...good, version: FORM_DRAFT_VERSION + 1 },
      { ...good, version: undefined },
      { ...good, referenceUrl: 1 },
      { ...good, name: null },
      { ...good, memo: 2 },
      { ...good, servingsTouched: 'yes' },
      { ...good, tagIds: 't-main' },
      { ...good, tagIds: [1] },
      { ...good, rows: 'row' },
      { ...good, rows: [null] },
      { ...good, rows: [{ ...row, name: 1 }] },
      { ...good, rows: [{ ...row, amount: 1 }] },
      { ...good, rows: [{ ...row, unit: null }] },
      { ...good, servings: 0 },
      { ...good, servings: 21 },
      { ...good, servings: 1.5 },
      { ...good, servings: '2' },
    ]
    for (const raw of broken) expect(parseSavedFields(raw)).toBeNull()
    expect(parseSavedFields(good)).toEqual(typed)
  })

  test('B-007: 料理の編集は登録してある中身から始まり、リンクや作り方が無ければ空欄', () => {
    expect(fieldsFromDish(dish)).toEqual({
      referenceUrl: COOKPAD,
      name: '回鍋肉',
      tagIds: ['t-main'],
      servings: 2,
      servingsTouched: false,
      rows: [{ name: 'キャベツ', amount: '1/4', unit: '個' }],
      memo: '強火で',
    })
    expect(fieldsFromDish({ ...dish, referenceUrl: null, memo: null })).toMatchObject({ referenceUrl: '', memo: '' })
  })

  test('B-008: 編集で何も変えていなければ、離れるときに聞かない', () => {
    const initial = fieldsFromDish(dish)
    expect(isDirty(initial, snapshot(fieldsFromDish(dish)))).toBe(false)
  })

  test('B-009: 編集でどれか1つでも欄を変えたら、離れる前に聞く', () => {
    const initial = fieldsFromDish(dish)
    const row = initial.rows[0]!
    const changed: Partial<FormFields>[] = [
      { referenceUrl: POST },
      { name: '回鍋肉 ' },
      { memo: '' },
      { servings: 3 },
      { tagIds: [] },
      { tagIds: ['t-main', 't-quick'] },
      { rows: [] },
      { rows: [row, { name: '豚バラ', amount: '', unit: '' }] },
      { rows: [{ ...row, name: '白菜' }] },
      { rows: [{ ...row, amount: '1/2' }] },
      { rows: [{ ...row, unit: '玉' }] },
    ]
    for (const change of changed) expect(isDirty(initial, snapshot({ ...initial, ...change }))).toBe(true)
  })

  test('B-010: 写真を差し替えたり外したりしても、変更として聞く', () => {
    const initial = fieldsFromDish(dish)
    expect(isDirty(initial, snapshot(initial, { kind: 'new', photo: PHOTO }))).toBe(true)
    expect(isDirty(initial, snapshot(initial, { kind: 'remove' }))).toBe(true)
  })

  test('B-011: 品目を外して付け直し、並びが変わっただけなら変更なし', () => {
    const initial = { ...fieldsFromDish(dish), tagIds: ['t-main', 't-quick'] }
    expect(isDirty(initial, snapshot({ ...initial, tagIds: ['t-quick', 't-main'] }))).toBe(false)
  })

  test('B-012: 何も打たずに閉じた打ちかけは前の続きとして出さず、空の欄から始まる(写真だけでも選んであれば前の続き)', () => {
    const blank = newDishStart(null, '')
    expect(reopen(blankFields())).toEqual(blank)
    expect(reopen({ ...blankFields(), servingsTouched: true })).toEqual(blank)
    expect(reopen(blankFields(), { kind: 'new', photo: PHOTO })).toEqual({ fields: blankFields(), photo: PHOTO, restored: true })
    expect(reopen({ ...blankFields(), name: '親' }).restored).toBe(true)
  })
})

const LINKS = [POST, `${POST}?igsh=abc`, COOKPAD, `${COOKPAD}?utm_source=share`, 'https://example.com/a', 'あとで探す', '']
const link = fc.oneof(fc.constantFrom(...LINKS), fc.string({ maxLength: 12 }))
const row = fc.record({ name: fc.string({ maxLength: 6 }), amount: fc.string({ maxLength: 4 }), unit: fc.string({ maxLength: 3 }) })
const fields: fc.Arbitrary<FormFields> = fc.record({
  referenceUrl: link,
  name: fc.string({ maxLength: 12 }),
  tagIds: fc.uniqueArray(fc.constantFrom('t1', 't2', 't3', 't4'), { maxLength: 4 }),
  servings: fc.integer({ min: 1, max: 20 }),
  servingsTouched: fc.boolean(),
  rows: fc.array(row, { maxLength: 4 }),
  memo: fc.string({ maxLength: 20 }),
})
const photo = fc.constantFrom<PhotoChange<typeof PHOTO>>(keep, { kind: 'remove' }, { kind: 'new', photo: PHOTO })

const sameLink = (a: string, b: string) => {
  const x = normalizeLink(a)
  const y = normalizeLink(b)
  return x.ok && y.ok ? x.url === y.url : a === b
}

const run = { seed: 20261217, numRuns: 500 }

describe('プロパティ(P)', () => {
  test('P-001: 何か打ってある打ちかけなら、どんな中身でも、残して読み直すと同じ欄と写真に戻る', () => {
    fc.assert(
      fc.property(fields, photo, (f, p) => {
        const nothingTyped = JSON.stringify({ ...f, servingsTouched: false }) === JSON.stringify(blankFields())
        fc.pre(p.kind === 'new' || !nothingTyped)
        expect(reopen(f, p)).toEqual({ fields: f, photo: p.kind === 'new' ? p.photo : null, restored: true })
      }),
      run,
    )
  })

  test('P-002: 共有から開くと、欄のリンクはいつも共有されたリンクと同じリンクを指す', () => {
    fc.assert(
      fc.property(fc.option(fields, { nil: null }), link, (saved, shared) => {
        fc.pre(shared !== '')
        const start = newDishStart(saved && { fields: saved, photo: null }, shared)
        expect(sameLink(start.fields.referenceUrl, shared)).toBe(true)
        expect(start.restored).toBe(saved !== null && sameLink(saved.referenceUrl, shared))
      }),
      run,
    )
  })

  test('P-003: 編集で欄を変えると変更ありになり、元の中身に戻すと変更なしに戻る', () => {
    fc.assert(
      fc.property(fields, fields, (initial, edited) => {
        const changed =
          edited.referenceUrl !== initial.referenceUrl ||
          edited.name !== initial.name ||
          edited.memo !== initial.memo ||
          edited.servings !== initial.servings ||
          JSON.stringify([...edited.tagIds].sort()) !== JSON.stringify([...initial.tagIds].sort()) ||
          JSON.stringify(edited.rows) !== JSON.stringify(initial.rows)
        expect(isDirty(initial, snapshot(edited))).toBe(changed)
        expect(isDirty(initial, snapshot({ ...initial, servingsTouched: edited.servingsTouched }))).toBe(false)
      }),
      run,
    )
  })
})
