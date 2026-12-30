import { and, asc, count, eq, gte, inArray, isNull, sql } from 'drizzle-orm'
import type { Db } from '~/db/client'
import { appOpens, chefCooks, chefForms, chefSights, chefs, cookLogCooks, cookLogs, dishes, logReactions, meals, tags } from '~/db/schema'
import { type Chef, type FormId, type Growth, type Omen, type Random, STAGES, type Stage, formOf, omenOf } from '~/lib/chef'
import {
  type ChefForm,
  type Cooking,
  type LoggedDish,
  type MealRecord,
  chefDishOf,
  cook,
  cookDaysOf,
  formNow,
  growUp,
  timesBefore,
} from '~/lib/chef-life'
import { type ChefPage, chefPages } from '~/lib/chef-page'
import {
  type ChefLife,
  type GrownForm,
  type Keepsake,
  type Scene,
  type SightReport,
  type WallPhoto,
  favoriteDish,
  keepsakes,
  pendingScenes,
  wallFor,
  wallPhotos,
} from '~/lib/chef-scenes'
import type { TagKey } from '~/lib/tags'
import { dishStats } from './queries'

export type ChefLook = { form: FormId; stage: Stage; shiny: boolean }
export type Farewell = { album: Keepsake[]; dish: { name: string; times: number; photoKey: string | null } | null; photo: WallPhoto }
export type SceneView = Exclude<Scene, { kind: 'graduated' }> | (Extract<Scene, { kind: 'graduated' }> & Farewell)
export type ChefPageView = Omit<ChefPage, 'favorite'> & { favorite: { name: string; times: number; photoKey: string | null } | null }
export type ChefView = ChefLook & { name: string; omen: Omen; scenes: SceneView[]; wall: WallPhoto[] }

type FormRow = typeof chefForms.$inferSelect
type Current = { id: string; name: string; startedAt: number; form: ChefForm }

const lookOf = (chef: Chef): ChefLook => ({ form: formOf(chef), stage: chef.stage, shiny: chef.shiny })

function chefOfRow(row: FormRow): Chef {
  const rest = { temper: row.temper, hidden: row.hidden, shiny: row.shiny }
  if (row.stage === 'toddler') return { stage: 'toddler', mood: row.mood, ...rest }
  if (row.stage === 'apprentice') return { stage: 'apprentice', mood: row.mood, way: row.way!, ...rest }
  return { stage: row.stage, mood: row.mood, way: row.way!, ...rest }
}

function formValues(chefId: string, { chef, since }: ChefForm): typeof chefForms.$inferInsert {
  if (chef.stage === 'baby' || chef.temper === null) throw new Error('a newborn has no evolved form to store')
  const way = chef.stage === 'toddler' ? null : chef.way
  return { chefId, stage: chef.stage, mood: chef.mood, way, temper: chef.temper, hidden: chef.hidden, shiny: chef.shiny, since }
}

async function currentChef(db: Db, householdId: string, today: string): Promise<Current> {
  const find = () => db.select().from(chefs).where(and(eq(chefs.householdId, householdId), isNull(chefs.graduatedOn)))
  const [existing] = await find()
  if (!existing) await db.insert(chefs).values({ id: crypto.randomUUID(), householdId, bornOn: today }).onConflictDoNothing()
  const born = existing ?? (await find())[0]!
  const rows = await db.select().from(chefForms).where(eq(chefForms.chefId, born.id))
  const form = formNow(born.bornOn, rows.map((row) => ({ chef: chefOfRow(row), since: row.since })))
  const startedAt = rows.find((row) => row.stage === form.chef.stage)?.createdAt ?? born.createdAt
  return { id: born.id, name: born.name, startedAt, form }
}

async function mealRecords(db: Db, householdId: string): Promise<Map<string, MealRecord>> {
  const inHousehold = eq(meals.householdId, householdId)
  const [mealRows, logRows, memoRows, cookRows] = await Promise.all([
    db
      .select({
        id: meals.id,
        on: meals.eatenOn,
        slot: meals.meal,
        finished: sql<boolean>`exists (select 1 from meal_finishes f where f.meal_id = ${meals.id})`.mapWith(Boolean),
      })
      .from(meals)
      .where(inHousehold),
    db
      .select({ id: cookLogs.id, mealId: cookLogs.mealId, dishId: cookLogs.dishId, logged: sql<number>`cook_logs.rowid` })
      .from(cookLogs)
      .innerJoin(meals, eq(meals.id, cookLogs.mealId))
      .where(inHousehold),
    db
      .select({ logId: logReactions.logId, key: tags.key })
      .from(logReactions)
      .innerJoin(tags, eq(tags.id, logReactions.tagId))
      .where(and(eq(tags.householdId, householdId), eq(tags.kind, 'memo'))),
    db
      .select({ logId: cookLogCooks.logId, cooks: count() })
      .from(cookLogCooks)
      .innerJoin(cookLogs, eq(cookLogs.id, cookLogCooks.logId))
      .innerJoin(meals, eq(meals.id, cookLogs.mealId))
      .where(inHousehold)
      .groupBy(cookLogCooks.logId),
  ])
  const memosOf = new Map<string, TagKey[]>()
  for (const { logId, key } of memoRows) if (key) memosOf.set(logId, [...(memosOf.get(logId) ?? []), key])
  const cooksOf = new Map(cookRows.map((r) => [r.logId, r.cooks]))
  const dishesOf = new Map<string, LoggedDish[]>()
  for (const log of logRows) {
    const dish = { dishId: log.dishId, memos: memosOf.get(log.id) ?? [], cooks: cooksOf.get(log.id) ?? 0, logged: log.logged }
    dishesOf.set(log.mealId!, [...(dishesOf.get(log.mealId!) ?? []), dish])
  }
  return new Map(mealRows.map(({ id, ...meal }) => [id, { ...meal, dishes: dishesOf.get(id) ?? [] }]))
}

async function growthOf(db: Db, householdId: string, chef: Current, records: Map<string, MealRecord>): Promise<Growth> {
  const [opened] = await db
    .select({ opens: count() })
    .from(appOpens)
    .where(and(eq(appOpens.householdId, householdId), gte(appOpens.openedAt, chef.startedAt)))
  return { days: cookDaysOf([...records.values()]), since: chef.form.since, opens: opened?.opens ?? 0 }
}

async function chefLives(db: Db, householdId: string): Promise<ChefLife[]> {
  const inHousehold = eq(chefs.householdId, householdId)
  const [chefRows, formRows] = await Promise.all([
    db.select().from(chefs).where(inHousehold).orderBy(asc(sql`chefs.rowid`)),
    db.select({ row: chefForms }).from(chefForms).innerJoin(chefs, eq(chefs.id, chefForms.chefId)).where(inHousehold),
  ])
  const grownOf = (chefId: string): GrownForm[] =>
    formRows
      .flatMap(({ row }) => (row.chefId === chefId ? [row] : []))
      .sort((a, b) => STAGES.indexOf(a.stage) - STAGES.indexOf(b.stage))
      .map((row) => ({ stage: row.stage, form: formOf(chefOfRow(row)), temper: row.temper, hidden: row.hidden, since: row.since }))
  return chefRows.map(({ id, name, bornOn, graduatedOn }) => ({ id, name, bornOn, leftOn: graduatedOn, forms: grownOf(id) }))
}

async function farewellOf(db: Db, lives: ChefLife[], chefId: string): Promise<Farewell> {
  const at = lives.findIndex((life) => life.id === chefId)
  const cooked = await db
    .select({ dishId: chefCooks.dishId, at: chefCooks.createdAt })
    .from(chefCooks)
    .where(eq(chefCooks.chefId, chefId))
  const favorite = favoriteDish(cooked)
  const [dish] = favorite
    ? await db.select({ name: dishes.name, photoKey: dishStats.photoKey }).from(dishes).where(eq(dishes.id, favorite.dishId))
    : []
  return {
    album: keepsakes(lives[at]!),
    dish: favorite && dish ? { ...dish, times: favorite.times } : null,
    photo: wallPhotos(lives.slice(0, at + 1)).at(-1)!,
  }
}

export async function chefPagesOf(db: Db, householdId: string): Promise<ChefPageView[]> {
  const [lives, cooked] = await Promise.all([
    chefLives(db, householdId),
    db
      .select({ chefId: chefCooks.chefId, dishId: chefCooks.dishId, on: meals.eatenOn, at: chefCooks.createdAt, outcome: chefCooks.outcome })
      .from(chefCooks)
      .innerJoin(meals, eq(meals.id, chefCooks.mealId))
      .innerJoin(chefs, eq(chefs.id, chefCooks.chefId))
      .where(eq(chefs.householdId, householdId)),
  ])
  const pages = chefPages(lives, cooked)
  const dishIds = [...new Set(pages.flatMap((p) => (p.favorite ? [p.favorite.dishId] : [])))]
  const dishRows = dishIds.length
    ? await db.select({ id: dishes.id, name: dishes.name, photoKey: dishStats.photoKey }).from(dishes).where(inArray(dishes.id, dishIds))
    : []
  const dishOf = new Map(dishRows.map(({ id, ...dish }) => [id, dish]))
  return pages.map(({ favorite, ...page }) => {
    const dish = favorite && dishOf.get(favorite.dishId)
    return { ...page, favorite: favorite && dish ? { ...dish, times: favorite.times } : null }
  })
}

export async function viewChef(db: Db, householdId: string, memberId: string, today: string): Promise<ChefView> {
  const chef = await currentChef(db, householdId, today)
  const [growth, lives, sights] = await Promise.all([
    mealRecords(db, householdId).then((records) => growthOf(db, householdId, chef, records)),
    chefLives(db, householdId),
    db.select({ chefId: chefSights.chefId, sight: chefSights.sight }).from(chefSights).where(eq(chefSights.memberId, memberId)),
  ])
  const scenes = pendingScenes(lives, (chefId, sight) => sights.some((s) => s.chefId === chefId && s.sight === sight))
  return {
    name: chef.name,
    ...lookOf(chef.form.chef),
    omen: omenOf(growth, chef.form.chef.temper),
    scenes: await Promise.all(
      scenes.map(async (scene) => (scene.kind === 'graduated' ? { ...scene, ...(await farewellOf(db, lives, scene.chefId)) } : scene)),
    ),
    wall: wallFor(lives, scenes),
  }
}

export async function markSight(db: Db, householdId: string, memberId: string, { chefId, sight }: SightReport): Promise<boolean> {
  const [owned] = await db.select({ id: chefs.id }).from(chefs).where(and(eq(chefs.id, chefId), eq(chefs.householdId, householdId)))
  if (!owned) return false
  await db.insert(chefSights).values({ memberId, chefId, sight }).onConflictDoNothing()
  return true
}

export async function nameChef(db: Db, householdId: string, name: string): Promise<void> {
  await db.update(chefs).set({ name }).where(and(eq(chefs.householdId, householdId), isNull(chefs.graduatedOn)))
}

async function cookOnce(db: Db, householdId: string, chef: Current, mealId: string, record: MealRecord | undefined, random: Random) {
  const stored = () => db.select().from(chefCooks).where(eq(chefCooks.mealId, mealId))
  const [done] = await stored()
  if (done) return done
  const dishId = chefDishOf(record?.dishes ?? [])
  if (!dishId) return undefined
  const cooked = await db
    .select({ chefId: chefCooks.chefId, dishId: chefCooks.dishId })
    .from(chefCooks)
    .innerJoin(chefs, eq(chefs.id, chefCooks.chefId))
    .where(eq(chefs.householdId, householdId))
  const rolled = cook(chef.form.chef.stage, timesBefore(cooked, chef.id, dishId), random)
  await db.insert(chefCooks).values({ mealId, chefId: chef.id, dishId, ...rolled }).onConflictDoNothing()
  const [saved] = await stored()
  return saved
}

async function growOnce(db: Db, householdId: string, chef: Current, growth: Growth, random: Random): Promise<void> {
  const grown = growUp(chef.form, growth, random)
  if (grown === null) return
  if (grown.next === 'graduated') {
    await db.batch([
      db
        .update(chefs)
        .set({ graduatedOn: grown.on })
        .where(and(eq(chefs.id, chef.id), isNull(chefs.graduatedOn))),
      db.insert(chefs).values({ id: crypto.randomUUID(), householdId, bornOn: grown.on }).onConflictDoNothing(),
    ])
    return
  }
  await db.insert(chefForms).values(formValues(chef.id, { chef: grown.next, since: grown.on })).onConflictDoNothing()
}

export async function cookForMeal(db: Db, householdId: string, mealId: string, today: string, random: Random): Promise<Cooking | null> {
  const chef = await currentChef(db, householdId, today)
  const records = await mealRecords(db, householdId)
  const cooked = await cookOnce(db, householdId, chef, mealId, records.get(mealId), random)
  if (!cooked) return null
  await growOnce(db, householdId, chef, await growthOf(db, householdId, chef, records), random)
  return { outcome: cooked.outcome, happening: cooked.happening }
}
