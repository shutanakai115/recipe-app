import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { todayInJapan } from '../../src/lib/today'
import { readIngredients } from '../../src/lib/ingredients'
import { type MarkRow, type StoredState, lineKey, planPortions, portionMarkId } from '../../src/lib/shopping'

type Row = Record<string, unknown>
type Dump = { tables: Record<string, Row[]> }

const read = (file: string) => JSON.parse(readFileSync(`.cloudflare/migcheck/${file}`, 'utf8')) as Dump
const before = read('before.json').tables
const beforeRatings = read('before-ratings.json').tables
const after = read('after.json').tables
const today = todayInJapan(0)

const byId = (rows: Row[], key = 'id') => new Map(rows.map((r) => [String(r[key]), r]))
const omit = (row: Row, keys: string[]) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)))

function portionsAfter() {
  const dishes = byId(after.dishes!)
  const marks = new Map<string, MarkRow>(
    after.shopping_marks!.map((m) => [
      portionMarkId(String(m.meal_plan_id), String(m.ingredient_key)),
      { state: m.state as StoredState, updatedAt: Number(m.updated_at) },
    ]),
  )
  const open = after.meal_plans!
    .filter((p) => String(p.planned_on) >= today && p.cook_log_id === null)
    .map((p) => {
      const dish = dishes.get(String(p.dish_id))!
      return {
        id: String(p.id),
        householdId: String(p.household_id),
        dishId: String(p.dish_id),
        dishName: String(dish.name),
        plannedOn: String(p.planned_on),
        servings: Number(p.servings),
        dishServings: Number(dish.servings),
        ingredients: readIngredients(String(dish.ingredients)),
      }
    })
  return { open, portions: planPortions(open, marks) }
}

const itemKey = (item: Row) => lineKey(String(item.text), (item.unit as string | null) ?? null, item.amount !== null)

describe('買い物リストの移し替え(0010・0011)', () => {
  const { open, portions } = portionsAfter()
  const openIds = new Set(open.map((p) => p.id))
  const portionByMark = new Map(portions.map((p) => [p.markId, p]))
  const links = before.shopping_item_plans!
  const plansOf = (itemId: string) => links.filter((l) => l.item_id === itemId).map((l) => String(l.meal_plan_id))
  const afterItems = byId(after.shopping_items!)

  test('予定は1件も消えず、listed_at のほかは変わらない', () => {
    expect(after.meal_plans!.map((p) => omit(p, ['outcome', 'meal']))).toEqual(
      before.meal_plans!.map((p) => omit(p, ['listed_at'])),
    )
  })

  test('印の key はどれも、画面が計算する予定の材料に当たる(SQL で作った key と lineKey が同じ)', () => {
    for (const m of after.shopping_marks!) {
      expect(portionByMark.has(portionMarkId(String(m.meal_plan_id), String(m.ingredient_key)))).toBe(true)
    }
  })

  test('移せた品目は消え、その予定の材料の分が同じ印(買った / まだ)で出る', () => {
    for (const item of before.shopping_items!) {
      const id = String(item.id)
      const targets = plansOf(id)
        .filter((planId) => openIds.has(planId))
        .map((planId) => portionByMark.get(portionMarkId(planId, itemKey(item))))
        .filter((p) => p !== undefined)
      if (targets.length === 0) continue
      expect(afterItems.has(id)).toBe(false)
      for (const portion of targets) expect(portion.state).toBe(item.checked_at === null ? null : 'bought')
    }
  })

  test('移せなかった品目は手で足した品目として、文字・量・単位・印がそのまま残る', () => {
    for (const item of before.shopping_items!) {
      const id = String(item.id)
      const moved = plansOf(id).some(
        (planId) => openIds.has(planId) && portionByMark.has(portionMarkId(planId, itemKey(item))),
      )
      if (moved) continue
      expect(omit(afterItems.get(id)!, ['state'])).toEqual(omit(item, ['checked_at']))
      expect(afterItems.get(id)!.state).toBe(item.checked_at === null ? null : 'bought')
    }
  })

  test('足し済みの予定から、前のリストに無かった材料が「まだ買っていない」として増えない', () => {
    const listed = new Set(before.meal_plans!.filter((p) => p.listed_at !== null).map((p) => String(p.id)))
    const unchecked = new Set(
      before.shopping_items!
        .filter((i) => i.checked_at === null)
        .flatMap((i) => plansOf(String(i.id)).map((planId) => portionMarkId(planId, itemKey(i)))),
    )
    for (const p of portions.filter((p) => listed.has(p.planId) && p.state === null)) {
      expect(unchecked.has(p.markId)).toBe(true)
    }
  })

  test('ほかの表の行は変わらない', () => {
    expect(after.households).toEqual(before.households!.map((h) => ({ ...h, day_start: 5 })))
    for (const table of ['members', 'dishes', 'cook_log_cooks', 'sessions', 'invites']) {
      expect(after[table], table).toEqual(before[table])
    }
    expect(after.cook_logs!.map((l) => omit(l, ['meal_id']))).toEqual(before.cook_logs)
  })
})

describe('予定の状態・タグ(0012・0013)', () => {
  test('家ごとに初めのタグが13個(評価5・メモ3・品目5)入り、時間のタグは残らない(反応の名前と残りの3つは 0016、時間は 0018 で列へ、評価とメモは 0020 で分ける)', () => {
    for (const household of after.households!) {
      const own = after.tags!.filter((t) => t.household_id === household.id && t.key !== null)
      expect(own.map((t) => `${t.kind}:${t.name}`).sort()).toEqual(
        [
          'rating:最高', 'rating:リピあり', 'rating:soso', 'rating:微妙', 'rating:苦手',
          'memo:失敗', 'memo:リベンジ', 'memo:レンジでラクチン',
          'course:主食', 'course:主菜', 'course:副菜', 'course:汁物', 'course:デザート',
        ].sort(),
      )
      expect(own.every((t) => Number(t.created_at) > 1_000_000_000_000)).toBe(true)
    }
  })

  test('記録と結んだ予定は「予定どおり作った」、ほかは状態なし。どの予定も時間は夕食', () => {
    for (const plan of after.meal_plans!) {
      expect(plan.outcome).toBe(plan.cook_log_id === null ? null : 'cooked')
      expect(plan.meal).toBe('dinner')
    }
  })

  test('記録と前の版のコメントはそのまま残り、★の表は消える', () => {
    expect(after.cook_logs!.map((l) => omit(l, ['meal_id']))).toEqual(before.cook_logs)
    expect(before.log_ratings!.length).toBeGreaterThan(0)
    expect(after.log_ratings).toBeUndefined()
    expect(after.log_comments).toEqual([])
  })
})

describe('本番の形をまねた家(scripts/migration-check/prod-shape-0009.sql)', () => {
  const { portions } = portionsAfter()
  const prod = portions.filter((p) => ['pA', 'pB', 'pC', 'pF', 'pG'].includes(p.planId))
  const state = (planId: string, name: string) => prod.find((p) => p.planId === planId && p.name === name)?.state

  test('予定の材料の印', () => {
    expect(state('pA', '玉ねぎ')).toBe('bought')
    expect(state('pB', '玉ねぎ')).toBe('bought')
    expect(state('pA', '豚こま肉')).toBeNull()
    expect(state('pA', '塩')).toBe('home')
    expect(state('pB', 'じゃがいも')).toBeNull()
    expect(state('pC', '鶏もも肉')).toBe('home')
    expect(state('pG', '玉ねぎ')).toBeNull()
    expect(state('pG', 'じゃがいも')).toBe('home')
    expect(prod.filter((p) => p.planId === 'pF').map((p) => p.state)).toEqual([null, null, null])
  })

  test('手で足した品目として残る物', () => {
    const items = after.shopping_items!.filter((i) => i.household_id === 'hh_prod')
    expect(items.map((i) => [i.id, i.text, i.state]).sort()).toEqual([
      ['s_p_04', '鶏むね肉', null],
      ['s_p_05', '豚こま肉', 'bought'],
      ['s_p_06', 'じゃがいも', null],
      ['s_p_08', '牛乳', null],
      ['s_p_09', '卵', 'bought'],
    ])
  })
})

describe('食事(0014)', () => {
  test('前からある記録はどの食事にも結ばず、いただきます・ごちそうさまの表は空で始まる', () => {
    expect(after.cook_logs!.length).toBeGreaterThan(0)
    expect(after.cook_logs!.every((l) => l.meal_id === null)).toBe(true)
    expect(after.meals).toEqual([])
    expect(after.meal_finishes).toEqual([])
  })
})

describe('時間をタグから外す(0018)', () => {
  test('どの予定にも時間が付いていて、予定はタグを指さない', () => {
    expect(after.meal_plans!.length).toBeGreaterThan(0)
    expect(after.meal_plans!.every((p) => p.meal !== null && !('meal_tag_id' in p))).toBe(true)
  })
})

describe('評価とメモに分ける(0020)', () => {
  const tagsBefore = byId(beforeRatings.tags!)
  const tagsAfter = byId(after.tags!)
  const keyOf = (tagId: unknown) => tagsAfter.get(String(tagId))?.key ?? `custom:${String(tagsAfter.get(String(tagId))?.name)}`
  const reactionsOf = (tables: Record<string, Row[]>, logId: string, memberId: string) =>
    tables.log_reactions!
      .filter((r) => r.log_id === logId && r.member_id === memberId)
      .map((r) => keyOf(r.tag_id))
      .sort()

  test('反応のタグは、最高・リピあり・soso・苦手が評価に、残り(自分で足したタグも)がメモになり、id と名前はそのまま', () => {
    expect(after.tags!.some((t) => t.kind === 'reaction')).toBe(false)
    for (const [id, tag] of tagsBefore) {
      const moved = tagsAfter.get(id)!
      expect(omit(moved, ['kind'])).toEqual(omit(tag, ['kind']))
      if (tag.kind !== 'reaction') expect(moved.kind).toBe(tag.kind)
      else expect(moved.kind).toBe(['best', 'repeat', 'soso', 'dislike'].includes(String(tag.key)) ? 'rating' : 'memo')
    }
  })

  test('どの家にも評価の微妙が1つ足される。自分で足した同じ名前のメモがあっても足す', () => {
    for (const household of after.households!) {
      const meh = after.tags!.filter((t) => t.household_id === household.id && t.key === 'meh')
      expect(meh.map((t) => [t.kind, t.name])).toEqual([['rating', '微妙']])
    }
    expect(tagsAfter.get('t_custom_meh')).toMatchObject({ kind: 'memo', name: '微妙', key: null })
  })

  test('1人1回の記録に評価が2つ以上あれば、点数の一番高い評価だけ残る。メモは消えない', () => {
    expect(beforeRatings.log_reactions!.length).toBe(11)
    expect(reactionsOf(after, 'l_demo_01', 'm_demo_1')).toEqual(['best', 'failed'])
    expect(reactionsOf(after, 'l_demo_01', 'm_demo_2')).toEqual(['soso'])
    expect(reactionsOf(after, 'l_demo_02', 'm_demo_1')).toEqual(['custom:ちょっと辛い', 'repeat'])
    expect(reactionsOf(after, 'l_demo_02', 'm_demo_2')).toEqual(['dislike'])
    expect(reactionsOf(after, 'l_p_1', 'm_p_a')).toEqual(['custom:微妙', 'soso'])
    expect(after.log_reactions!.length).toBe(8)
  })
})
