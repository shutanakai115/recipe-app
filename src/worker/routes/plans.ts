import { and, eq, gte, inArray, isNull, lt, lte, or } from 'drizzle-orm'
import { Hono } from 'hono'
import { validator } from 'hono/validator'
import { getDb } from '~/db/client'
import { cookLogCooks, cookLogs, dishes, logComments, logReactions, mealPlans, members } from '~/db/schema'
import { addDays, isIsoDate, todayInJapan } from '~/lib/dates'
import {
  ASK_DAYS,
  type OutcomeRequest,
  type PlanPatch,
  SUGGEST_PLAN_GAP,
  type SavePlanInput,
  type ValidOutcome,
  type ValidPlan,
  parseOutcomeInput,
  parsePlanInput,
  parsePlanPatch,
  plansToAsk,
  suggestDishes,
} from '~/lib/plans'
import {
  defaultMealTagId,
  dishIdByName,
  ensureDish,
  householdServings,
  keepBoughtShares,
  listDishSummaries,
  listPlans,
  listTags,
  ownsTags,
} from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

const NOT_FOUND = '予定が見つかりません'

const dateQuery = validator('query', (query) => ({ date: isIsoDate(query.date) ? query.date : todayInJapan() }))

// 献立の予定。どれも Cookie の端末の家の予定だけを扱い、他の家の予定 id は「無い」と同じ 404 にする
export const planRoutes = new Hono<AppEnv>()
  .use(requireSession)
  // 献立に追加するシートの中身。その日のおすすめと、全部の料理(並び・検索・タグの絞り込みは画面で行う)と、タグ
  .get('/choices', dateQuery, async (c) => {
    const { date } = c.req.valid('query')
    const { householdId } = c.var.auth
    const db = getDb()
    const [dishRows, nearby, tagList] = await Promise.all([
      listDishSummaries(db, householdId, todayInJapan()),
      db
        .select({ dishId: mealPlans.dishId, plannedOn: mealPlans.plannedOn })
        .from(mealPlans)
        .where(
          and(
            eq(mealPlans.householdId, householdId),
            gte(mealPlans.plannedOn, addDays(date, -SUGGEST_PLAN_GAP)),
            lte(mealPlans.plannedOn, addDays(date, SUGGEST_PLAN_GAP)),
            // 作らなかった予定・別の料理を作った予定は、その料理を食べていないので数えない
            or(isNull(mealPlans.outcome), eq(mealPlans.outcome, 'cooked')),
          ),
        ),
      listTags(db, householdId),
    ])
    return c.json({ date, suggestions: suggestDishes(dishRows, nearby, date), dishes: dishRows, tags: tagList }, 200)
  })
  // 前の日までの、状態の付いていない予定(今日の献立カードの上で聞く)。date は画面の今日
  .get('/to-ask', dateQuery, async (c) => {
    const { date } = c.req.valid('query')
    const plans = await listPlans(
      getDb(),
      c.var.auth.householdId,
      and(gte(mealPlans.plannedOn, addDays(date, -ASK_DAYS)), lt(mealPlans.plannedOn, date), isNull(mealPlans.outcome)),
    )
    return c.json({ plans: plansToAsk(plans, date) }, 200)
  })
  .get('/:id', async (c) => {
    const [plan] = await listPlans(getDb(), c.var.auth.householdId, eq(mealPlans.id, c.req.param('id')))
    if (!plan) return fail(c, 404, NOT_FOUND)
    return c.json({ plan }, 200)
  })
  // 料理をその日の献立に追加する。新しい料理名なら料理も作る(記録0件)。
  // 人数を省くと家の外していないメンバーの数、時間を省くと家の「夕食」
  .post('/', jsonBody<SavePlanInput, ValidPlan>(parsePlanInput), async (c) => {
    const input = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    if (input.mealTagId && !(await ownsTags(db, householdId, 'meal', [input.mealTagId]))) {
      return fail(c, 400, '時間が見つかりません')
    }
    const planId = crypto.randomUUID()
    const plan = {
      id: planId,
      householdId,
      plannedOn: input.plannedOn,
      servings: input.servings ?? householdServings(householdId),
      mealTagId: input.mealTagId === undefined ? defaultMealTagId(householdId) : input.mealTagId,
    }
    if ('id' in input.dish) {
      const [dish] = await db
        .select({ id: dishes.id })
        .from(dishes)
        .where(and(eq(dishes.id, input.dish.id), eq(dishes.householdId, householdId)))
      if (!dish) return fail(c, 404, '料理が見つかりません')
      await db.insert(mealPlans).values({ ...plan, dishId: dish.id })
    } else {
      await db.batch([
        ensureDish(db, householdId, input.dish.name),
        db.insert(mealPlans).values({ ...plan, dishId: dishIdByName(householdId, input.dish.name) }),
      ])
    }
    return c.json({ ok: true as const, planId }, 200)
  })
  // 別の日へ動かす・人数を変える・時間を変える
  .patch('/:id', jsonBody<PlanPatch, PlanPatch>(parsePlanPatch), async (c) => {
    const patch = c.req.valid('json')
    const { householdId } = c.var.auth
    const owned = and(eq(mealPlans.id, c.req.param('id')), eq(mealPlans.householdId, householdId))
    const db = getDb()
    if (patch.mealTagId && !(await ownsTags(db, householdId, 'meal', [patch.mealTagId]))) {
      return fail(c, 400, '時間が見つかりません')
    }
    const updated =
      Object.keys(patch).length > 0
        ? await db.update(mealPlans).set(patch).where(owned).returning({ id: mealPlans.id })
        : await db.select({ id: mealPlans.id }).from(mealPlans).where(owned)
    if (updated.length === 0) return fail(c, 404, NOT_FOUND)
    return c.json({ ok: true as const }, 200)
  })
  // 予定の状態を付ける(予定どおり作った / 別の料理を作った / 作らなかった)・取り消す。
  // 作ったときは記録を作り、この端末の人の反応と、作った人を一緒に書く(1つのバッチ = 1トランザクション)
  .post('/:id/outcome', jsonBody<OutcomeRequest, ValidOutcome>(parseOutcomeInput), async (c) => {
    const input = c.req.valid('json')
    const { householdId, memberId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const owned = and(eq(mealPlans.id, id), eq(mealPlans.householdId, householdId))
    const [plan] = await db
      .select({ dishId: mealPlans.dishId, plannedOn: mealPlans.plannedOn, outcome: mealPlans.outcome, cookLogId: mealPlans.cookLogId })
      .from(mealPlans)
      .where(owned)
    if (!plan) return fail(c, 404, NOT_FOUND)

    if (input.outcome === null) {
      if (plan.cookLogId) return fail(c, 409, '記録のある予定は、記録を消すと戻ります')
      await db.update(mealPlans).set({ outcome: null }).where(and(owned, isNull(mealPlans.cookLogId)))
      return c.json({ ok: true as const, logId: null }, 200)
    }
    if (plan.outcome !== null) return fail(c, 409, 'この予定にはもう状態が付いています')
    const stillOpen = and(owned, isNull(mealPlans.outcome))
    // 作らなかった・別の料理を作ったときは、この予定の分で買ってあった物を「買った物」として残す
    const keepBought = input.outcome === 'cooked' ? [] : await keepBoughtShares(db, householdId, id)
    if (input.outcome === 'skipped' || (input.outcome === 'other' && input.dish === null)) {
      await db.batch([db.update(mealPlans).set({ outcome: input.outcome }).where(stillOpen), ...keepBought])
      return c.json({ ok: true as const, logId: null }, 200)
    }

    // 作った人は外していないこの家のメンバーだけ、反応はこの家の反応のタグだけ
    const [activeCooks, tagsOk] = await Promise.all([
      input.cooks.length === 0
        ? Promise.resolve([])
        : db
            .select({ id: members.id })
            .from(members)
            .where(and(eq(members.householdId, householdId), inArray(members.id, input.cooks), isNull(members.archivedAt))),
      ownsTags(db, householdId, 'reaction', input.reaction.tagIds),
    ])
    if (activeCooks.length !== input.cooks.length) return fail(c, 400, 'メンバーが見つかりません')
    if (!tagsOk) return fail(c, 400, 'タグが見つかりません')

    let dishId = plan.dishId as string | ReturnType<typeof dishIdByName>
    const createDish = []
    if (input.outcome === 'other' && input.dish) {
      if ('id' in input.dish) {
        const [dish] = await db
          .select({ id: dishes.id })
          .from(dishes)
          .where(and(eq(dishes.id, input.dish.id), eq(dishes.householdId, householdId)))
        if (!dish) return fail(c, 404, '料理が見つかりません')
        dishId = dish.id
      } else {
        createDish.push(ensureDish(db, householdId, input.dish.name))
        dishId = dishIdByName(householdId, input.dish.name)
      }
    }

    const logId = crypto.randomUUID()
    const { tagIds, comment } = input.reaction
    const [first, ...rest] = [
      ...keepBought,
      ...createDish,
      db.insert(cookLogs).values({ id: logId, dishId, cookedOn: plan.plannedOn }),
      ...(tagIds.length > 0
        ? [db.insert(logReactions).values(tagIds.map((tagId) => ({ logId, memberId, tagId })))]
        : []),
      ...(comment ? [db.insert(logComments).values({ logId, memberId, comment, updatedAt: Date.now() })] : []),
      ...(input.cooks.length > 0
        ? [db.insert(cookLogCooks).values(input.cooks.map((cook) => ({ logId, memberId: cook })))]
        : []),
      db.update(mealPlans).set({ outcome: input.outcome, cookLogId: logId }).where(stillOpen),
    ]
    await db.batch([first!, ...rest])
    return c.json({ ok: true as const, logId }, 200)
  })
  // 予定をやめる(先の予定。今日までの予定は「作らなかった」で残す)。買い物リストのこの予定の材料も一緒に消え(印も CASCADE で消える)、
  // 買ってあった物だけは「買った物」として残す(同じバッチ = 1トランザクションで書く)
  .delete('/:id', async (c) => {
    const { householdId } = c.var.auth
    const id = c.req.param('id')
    const db = getDb()
    const keepBought = await keepBoughtShares(db, householdId, id)
    const deletePlan = db
      .delete(mealPlans)
      .where(and(eq(mealPlans.id, id), eq(mealPlans.householdId, householdId)))
      .returning({ id: mealPlans.id })
    const [deleted] = await db.batch([deletePlan, ...keepBought])
    if (deleted.length === 0) return fail(c, 404, NOT_FOUND)
    return c.json({ ok: true as const }, 200)
  })
