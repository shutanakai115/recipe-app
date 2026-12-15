import { and, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { type Db, getDb } from '~/db/client'
import { cookLogs, dishTags, dishes, mealPlans } from '~/db/schema'
import { todayInJapan } from '~/lib/dates'
import { type DishInput, type DishRequest, parseDishInput, parseDishesSearch } from '~/lib/dishes'
import { ingredientCatalog } from '~/lib/ingredient-catalog'
import { readIngredients } from '~/lib/ingredients'
import { deletePhotoObjects, photoForm, putPhoto } from '../photos'
import { activeOnly, dishStats, listDishSummaries, listLogs, listMembers, listPlans, ownsTags } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

const cookedBy = (memberId: string) =>
  sql`exists (select 1 from cook_log_cooks c join cook_logs l on l.id = c.log_id where l.dish_id = dishes.id and c.member_id = ${memberId})`

async function findDish(householdId: string, id: string) {
  const [dish] = await getDb()
    .select({
      id: dishes.id,
      name: dishes.name,
      referenceUrl: dishes.referenceUrl,
      servings: dishes.servings,
      ingredients: dishes.ingredients,
      memo: dishes.memo,
      ownPhotoKey: dishes.photoKey,
      ...dishStats,
    })
    .from(dishes)
    .where(and(eq(dishes.id, id), eq(dishes.householdId, householdId)))
  return dish && { ...dish, ingredients: readIngredients(dish.ingredients) }
}

async function nameTaken(householdId: string, name: string, exceptId?: string) {
  if (!name) return false
  const [clash] = await getDb()
    .select({ id: dishes.id })
    .from(dishes)
    .where(
      and(
        eq(dishes.householdId, householdId),
        eq(dishes.name, name),
        exceptId ? ne(dishes.id, exceptId) : undefined,
      ),
    )
  return !!clash
}

const toRow = ({ tagIds: _tagIds, ...input }: DishInput) => ({ ...input, ingredients: JSON.stringify(input.ingredients) })

const setCourseTags = (db: Db, dishId: string, tagIds: string[]) => [
  db.delete(dishTags).where(eq(dishTags.dishId, dishId)),
  ...(tagIds.length > 0 ? [db.insert(dishTags).values(tagIds.map((tagId) => ({ dishId, tagId })))] : []),
]

const owned = (householdId: string, id: string) => and(eq(dishes.id, id), eq(dishes.householdId, householdId))

const NOT_FOUND = '料理が見つかりません'
const DUPLICATE = '同じ名前の料理がもうあります'

export const dishRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get(
    '/',
    validator('query', (query) => parseDishesSearch(query)),
    async (c) => {
      const { cook } = c.req.valid('query')
      const { householdId } = c.var.auth
      const db = getDb()
      const [memberList, dishList] = await Promise.all([
        listMembers(db, householdId),
        listDishSummaries(db, householdId, todayInJapan(), cook ? cookedBy(cook) : undefined),
      ])
      return c.json({ members: activeOnly(memberList), dishes: dishList }, 200)
    },
  )
  .post('/', jsonBody<DishRequest, DishInput>(parseDishInput), async (c) => {
    const { householdId } = c.var.auth
    const input = c.req.valid('json')
    if (await nameTaken(householdId, input.name)) return fail(c, 409, DUPLICATE)
    const db = getDb()
    if (!(await ownsTags(db, householdId, 'course', input.tagIds))) return fail(c, 400, 'タグが見つかりません')
    const id = crypto.randomUUID()
    await db.batch([db.insert(dishes).values({ id, householdId, ...toRow(input) }), ...setCourseTags(db, id, input.tagIds)])
    return c.json({ ok: true as const, id }, 200)
  })
  .get('/ingredients', async (c) => {
    const rows = await getDb()
      .select({ ingredients: dishes.ingredients })
      .from(dishes)
      .where(eq(dishes.householdId, c.var.auth.householdId))
    return c.json({ ingredients: ingredientCatalog(rows.map((r) => readIngredients(r.ingredients))) }, 200)
  })
  .get('/:id', async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const [dish, [summary], memberList, logs, plans] = await Promise.all([
      findDish(householdId, id),
      listDishSummaries(db, householdId, todayInJapan(), eq(dishes.id, id)),
      listMembers(db, householdId),
      listLogs(db, householdId, eq(cookLogs.dishId, id)),
      listPlans(db, householdId, and(eq(mealPlans.dishId, id), isNull(mealPlans.outcome))),
    ])
    if (!dish || !summary) return fail(c, 404, NOT_FOUND)
    const { courseTagIds, reactions, liked } = summary
    return c.json({ dish: { ...dish, tagIds: courseTagIds, reactions, liked }, members: memberList, logs, plans }, 200)
  })
  .put('/:id', jsonBody<DishRequest, DishInput>(parseDishInput), async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const input = c.req.valid('json')
    if (!(await findDish(householdId, id))) return fail(c, 404, NOT_FOUND)
    if (await nameTaken(householdId, input.name, id)) return fail(c, 409, DUPLICATE)
    const db = getDb()
    if (!(await ownsTags(db, householdId, 'course', input.tagIds))) return fail(c, 400, 'タグが見つかりません')
    await db.batch([
      db.update(dishes).set(toRow(input)).where(and(eq(dishes.id, id), eq(dishes.householdId, householdId))),
      ...setCourseTags(db, id, input.tagIds),
    ])
    return c.json({ ok: true as const }, 200)
  })
  .delete('/:id', async (c) => {
    const db = getDb()
    const where = owned(c.var.auth.householdId, c.req.param('id'))
    const [logPhotos, dishPhoto] = await db.batch([
      db
        .select({ photoKey: cookLogs.photoKey })
        .from(cookLogs)
        .innerJoin(dishes, eq(dishes.id, cookLogs.dishId))
        .where(and(where, isNotNull(cookLogs.photoKey))),
      db.select({ photoKey: dishes.photoKey }).from(dishes).where(where),
      db.delete(dishes).where(where),
    ])
    await deletePhotoObjects([...logPhotos, ...dishPhoto].map((p) => p.photoKey))
    return c.json({ ok: true as const }, 200)
  })
  .post('/:id/photo', photoForm, async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const { full, thumb } = c.req.valid('form')
    const db = getDb()
    const where = owned(householdId, id)
    const [dish] = await db.select({ id: dishes.id }).from(dishes).where(where)
    if (!dish) return fail(c, 404, NOT_FOUND)

    const photoKey = await putPhoto(householdId, id, full, thumb)
    const [before, updated] = await db.batch([
      db.select({ photoKey: dishes.photoKey }).from(dishes).where(where),
      db.update(dishes).set({ photoKey }).where(where).returning({ id: dishes.id }),
    ])
    if (updated.length === 0) {
      await deletePhotoObjects([photoKey])
      return fail(c, 404, NOT_FOUND)
    }
    await deletePhotoObjects([before[0]?.photoKey ?? null])
    return c.json({ ok: true as const, photoKey }, 200)
  })
  .delete('/:id/photo', async (c) => {
    const db = getDb()
    const where = owned(c.var.auth.householdId, c.req.param('id'))
    const [before, updated] = await db.batch([
      db.select({ photoKey: dishes.photoKey }).from(dishes).where(where),
      db.update(dishes).set({ photoKey: null }).where(where).returning({ id: dishes.id }),
    ])
    if (updated.length === 0) return fail(c, 404, NOT_FOUND)
    await deletePhotoObjects([before[0]?.photoKey ?? null])
    return c.json({ ok: true as const }, 200)
  })
