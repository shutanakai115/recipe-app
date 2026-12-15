// pnpm db:check-migration が書き出した before.json(0009 まで)と after.json(全部流したあと)を比べる
import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { todayInJapan } from '../../src/lib/dates'
import { readIngredients } from '../../src/lib/ingredients'
import { type MarkRow, type StoredState, lineKey, planPortions, portionMarkId } from '../../src/lib/shopping'

type Row = Record<string, unknown>
type Dump = { tables: Record<string, Row[]> }

const read = (file: string) => JSON.parse(readFileSync(`.wrangler/migcheck/${file}`, 'utf8')) as Dump
const before = read('before.json').tables
const after = read('after.json').tables
const today = todayInJapan()

const byId = (rows: Row[], key = 'id') => new Map(rows.map((r) => [String(r[key]), r]))
const omit = (row: Row, keys: string[]) => Object.fromEntries(Object.entries(row).filter(([k]) => !keys.includes(k)))

// 予定の材料の内訳を、画面と同じ関数で after の DB から計算する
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
    expect(after.meal_plans!.map((p) => omit(p, ['outcome', 'meal_tag_id']))).toEqual(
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
    for (const table of ['households', 'members', 'dishes', 'cook_log_cooks', 'sessions', 'invites']) {
      expect(after[table], table).toEqual(before[table])
    }
    expect(after.cook_logs!.map((l) => omit(l, ['meal_id']))).toEqual(before.cook_logs)
  })
})

describe('予定の状態・タグ(0012・0013)', () => {
  test('家ごとに初めのタグが17個(反応7・品目5・時間5)、決まった順で入る(間食は 0015、反応の名前と残りの3つは 0016)', () => {
    for (const household of after.households!) {
      const own = after.tags!.filter((t) => t.household_id === household.id).sort((a, b) => Number(a.created_at) - Number(b.created_at))
      expect(own.map((t) => `${t.kind}:${t.name}`)).toEqual([
        'reaction:最高', 'reaction:リピあり', 'reaction:苦手', 'reaction:失敗',
        'reaction:リベンジ', 'reaction:レンジでラクチン', 'reaction:soso',
        'course:主食', 'course:主菜', 'course:副菜', 'course:汁物', 'course:デザート',
        'meal:朝食', 'meal:昼食', 'meal:間食', 'meal:夕食', 'meal:夜食',
      ])
    }
  })

  test('記録と結んだ予定は「予定どおり作った」、ほかは状態なし。どの予定も時間は夕食', () => {
    const dinner = new Map(after.tags!.filter((t) => t.name === '夕食').map((t) => [t.household_id, t.id]))
    for (const plan of after.meal_plans!) {
      expect(plan.outcome).toBe(plan.cook_log_id === null ? null : 'cooked')
      expect(plan.meal_tag_id).toBe(dinner.get(plan.household_id))
    }
  })

  test('記録と前の版のコメントはそのまま残り、★の表は消える', () => {
    expect(after.cook_logs!.map((l) => omit(l, ['meal_id']))).toEqual(before.cook_logs)
    expect(before.log_ratings!.length).toBeGreaterThan(0)
    expect(after.log_ratings).toBeUndefined()
    expect(after.log_reactions).toEqual([])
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

describe('時間のタグの固定(0015)', () => {
  test('どの予定にも時間が付いている', () => {
    expect(after.meal_plans!.length).toBeGreaterThan(0)
    expect(after.meal_plans!.every((p) => p.meal_tag_id !== null)).toBe(true)
  })
})
