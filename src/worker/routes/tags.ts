import { and, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { getDb } from '~/db/client'
import { tags } from '~/db/schema'
import { type TagInput, canDeleteTag, parseTagInput } from '~/lib/tags'
import { listTags } from '../queries'
import { type AppEnv, fail, jsonBody, requireSession } from '../session'

// 家ごとのタグ(反応・品目・時間)。反応と品目は、足すのは反応のシート・料理の登録から、消すのは設定から。
// 最初からあるタグと時間のタグは消せず、時間のタグは足せない。名前は直せない。消すと付けた記録・料理から外れる(CASCADE)
export const tagRoutes = new Hono<AppEnv>()
  .use(requireSession)
  .get('/', async (c) => c.json({ tags: await listTags(getDb(), c.var.auth.householdId) }, 200))
  // 同じ種類に同じ名前のタグがあれば、それを返す(2人が同時に足しても1つになる)
  .post('/', jsonBody<TagInput, TagInput>(parseTagInput), async (c) => {
    const { kind, name } = c.req.valid('json')
    const { householdId } = c.var.auth
    const db = getDb()
    await db.insert(tags).values({ id: crypto.randomUUID(), householdId, kind, name }).onConflictDoNothing()
    const [tag] = await db
      .select({ id: tags.id, kind: tags.kind, name: tags.name })
      .from(tags)
      .where(and(eq(tags.householdId, householdId), eq(tags.kind, kind), eq(tags.name, name)))
    return c.json({ ok: true as const, tag: tag! }, 200)
  })
  .delete('/:id', async (c) => {
    const owned = and(eq(tags.id, c.req.param('id')), eq(tags.householdId, c.var.auth.householdId))
    const db = getDb()
    const [tag] = await db.select({ kind: tags.kind, name: tags.name }).from(tags).where(owned)
    if (!tag) return fail(c, 404, 'タグが見つかりません')
    if (!canDeleteTag(tag)) return fail(c, 409, '最初からあるタグは消せません')
    await db.delete(tags).where(owned)
    return c.json({ ok: true as const }, 200)
  })
