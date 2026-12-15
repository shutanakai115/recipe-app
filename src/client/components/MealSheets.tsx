import { revalidate } from '@solidjs/router'
import { For, Show, createMemo, createSignal, onSettled } from 'solid-js'
import { formatDay, localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import type { PlanFate } from '~/lib/meals'
import { filterDishes, foldKana, searchWords } from '~/lib/search'
import type { LogEntry, PlanEntry } from '~/worker/queries'
import { client, errorMessage, getChoices, getMe, getMeal, send, showNotice } from '../api'
import { type ResizedPhoto, resizePhoto, uploadLogPhoto } from '../photo-upload'
import { Boundary } from './Boundary'
import { Icon } from './Icon'
import { DishName } from './LinkBadge'
import { MoveDayPicker, firstMoveDay } from './MoveDayPicker'
import { PhotoPicker, PhotoThumb } from './Photo'
import { ReactionFields } from './ReactionSheet'
import { Sheet } from './Sheet'

const primary =
  'min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300'
const choice = (on: boolean) => [
  'flex min-h-11 items-center gap-1 rounded-full border px-4 text-sm',
  on ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700' : 'border-stone-300 bg-white text-stone-600',
]

type DishRef = { dishId: string } | { name: string }

const toggleId = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id])
type Picked = { key: string; ref: DishRef; label: string }
type Photo = { resized: ResizedPhoto; preview: string }
const pickedDishIds = (added: Picked[]) => added.flatMap((a) => ('dishId' in a.ref ? [a.ref.dishId] : []))

// 料理ごとの写真(なしでもよい)。選んだら縮めてプレビューを出す
function usePhotos() {
  const [photos, setPhotos] = createSignal<Record<string, Photo>>({})
  const [busy, setBusy] = createSignal<string | null>(null)
  const drop = (key: string) =>
    setPhotos((prev) => {
      if (prev[key]) URL.revokeObjectURL(prev[key].preview)
      const { [key]: _, ...rest } = prev
      return rest
    })
  const pick = async (key: string, file: File) => {
    setBusy(key)
    try {
      const resized = await resizePhoto(file)
      drop(key)
      setPhotos((prev) => ({ ...prev, [key]: { resized, preview: URL.createObjectURL(resized.thumb) } }))
    } catch {
      showNotice('この画像は読めませんでした')
    } finally {
      setBusy(null)
    }
  }
  onSettled(() => () => Object.values(photos()).forEach((p) => URL.revokeObjectURL(p.preview)))
  // 記録を作ったあとに、記録ごとに写真を送る。送れなかった写真は、記録のカードから付け直してもらう
  const upload = async (pairs: { key: string; logId: string }[]) => {
    const failed = (
      await Promise.all(
        pairs.map(({ key, logId }) => {
          const photo = photos()[key]
          return photo ? uploadLogPhoto(logId, photo.resized, null).then(() => false, () => true) : false
        }),
      )
    ).some(Boolean)
    if (failed) showNotice('記録は保存しました。送れなかった写真は、記録のカードから付け直してください')
  }
  return { photos, busy, pick, drop, upload }
}

function PhotoSlot(props: { photos: ReturnType<typeof usePhotos>; key: string; disabled: boolean }) {
  const photo = () => props.photos.photos()[props.key]
  return (
    <div class="flex items-center gap-2">
      <Show when={photo()}>{(p) => <img src={p().preview} alt="" class="size-12 rounded-lg object-cover" />}</Show>
      <PhotoPicker
        label={props.photos.busy() === props.key ? '縮小しています…' : photo() ? '撮り直す' : '写真を撮る'}
        disabled={props.disabled || props.photos.busy() !== null}
        onPick={(file) => void props.photos.pick(props.key, file)}
      />
      <Show when={photo()}>
        <button
          type="button"
          class="min-h-11 rounded-lg px-2 text-sm text-stone-500 active:bg-stone-100"
          onClick={() => props.photos.drop(props.key)}
        >
          外す
        </button>
      </Show>
    </div>
  )
}

// 予定にない料理を足す。一覧の料理から選ぶか、一覧に無い名前を打って料理として追加する
function DishPicker(props: { date: string; exclude: string[]; onPick: (picked: Picked) => void }) {
  const data = createMemo(() => getChoices(props.date))
  const [text, setText] = createSignal('')
  const q = () => text().trim()
  const matches = createMemo(() =>
    q()
      ? filterDishes(
          data().dishes.filter((d) => !props.exclude.includes(d.id)),
          searchWords(text()),
          [],
        ).sort((a, b) => a.name.localeCompare(b.name, 'ja'))
      : [],
  )
  const known = () => data().dishes.some((d) => foldKana(d.name) === foldKana(q()))
  const done = (picked: Picked) => {
    setText('')
    props.onPick(picked)
  }
  return (
    <div class="flex flex-col gap-2" data-dish-picker>
      <input
        type="search"
        aria-label="予定にない料理"
        placeholder="料理名でさがす・新しい名前"
        autocomplete="off"
        class="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500"
        value={text()}
        onInput={(e) => setText(e.currentTarget.value)}
      />
      <Show when={q() && !known()}>
        <section class="flex flex-col gap-2 rounded-xl border border-dashed border-brand-500 bg-brand-50 p-3" data-new-dish-choice>
          <p class="text-sm font-semibold text-brand-800">「{q()}」は料理の一覧にありません</p>
          <button
            type="button"
            class="flex min-h-11 items-center justify-center rounded-xl bg-brand-600 px-2 text-sm font-semibold text-white active:bg-brand-700"
            onClick={() => done({ key: `name:${q()}`, ref: { name: q() }, label: q() })}
          >
            料理として追加する
          </button>
        </section>
      </Show>
      <Show when={matches().length > 0}>
        <ul class="max-h-60 divide-y divide-stone-200 overflow-y-auto rounded-xl border border-stone-200 bg-white">
          <For keyed={(d) => d.id} each={matches()}>
            {(dish) => (
              <li>
                <button
                  type="button"
                  class="flex min-h-12 w-full items-center px-3 py-2 text-left active:bg-stone-50"
                  onClick={() => done({ key: `dish:${dish().id}`, ref: { dishId: dish().id }, label: dishLabel(dish().name) })}
                >
                  <span class="min-w-0 truncate font-medium">
                    <DishName name={dish().name} url={dish().referenceUrl} />
                  </span>
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  )
}

// 足した料理の並び。写真と、外すボタン
function AddedList(props: {
  added: Picked[]
  photos: ReturnType<typeof usePhotos>
  disabled: boolean
  onRemove: (key: string) => void
}) {
  return (
    <For keyed={(a) => a.key} each={props.added}>
      {(item) => (
        <li class="flex flex-col gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2" data-added-dish={item().label}>
          <div class="flex items-center justify-between gap-2">
            <span class="min-w-0 font-semibold break-words">
              {item().label}
              <span class="ml-2 text-xs font-normal text-stone-500">予定になかった料理</span>
            </span>
            <button
              type="button"
              aria-label={`${item().label}を外す`}
              class="flex size-11 shrink-0 items-center justify-center rounded-lg text-stone-500 active:bg-stone-100"
              onClick={() => props.onRemove(item().key)}
            >
              <Icon name="x" class="size-4" />
            </button>
          </div>
          <PhotoSlot photos={props.photos} key={item().key} disabled={props.disabled} />
        </li>
      )}
    </For>
  )
}

// 作った人。食事に1回選び、その食事で作った料理の全部に付く
function CooksPicker(props: { cooks: string[]; onToggle: (id: string) => void }) {
  const me = createMemo(() => getMe())
  const activeMembers = createMemo(() => me().members.filter((m) => !m.archived))
  const toggle = (id: string) => props.onToggle(id)
  return (
    <fieldset class="flex flex-col gap-1">
      <legend class="mb-1 text-sm font-medium text-stone-600">作った人</legend>
      <div class="flex flex-wrap gap-2">
        <For keyed={(m) => m.id} each={activeMembers()}>
          {(member) => (
            <button
              type="button"
              aria-pressed={props.cooks.includes(member().id) ? 'true' : 'false'}
              class={choice(props.cooks.includes(member().id))}
              onClick={() => toggle(member().id)}
            >
              <Show when={props.cooks.includes(member().id)}>
                <Icon name="check" class="size-4" />
              </Show>
              {member().name}
            </button>
          )}
        </For>
      </div>
    </fieldset>
  )
}

type Unchecked = { fate: 'move'; to: string } | { fate: 'stop' }
const moveTo = (fate: Unchecked) => (fate.fate === 'move' ? fate.to : null)

// いただきます(食べる前に1人が押す)。作った料理に印を付けて料理ごとに写真を撮る。予定にない料理はここで足し、
// 印を外した料理は別の日にずらすかやめる。作った人は食事に1回選び、作った料理の全部に付く。
// 1つも作らなかったときは「決める」になり、予定をずらす・やめるだけ(いただきますにはしない)
export function StartMealSheet(props: {
  date: string
  mealTagId: string
  label: string
  plans: PlanEntry[]
  onClose: () => void
}) {
  return (
    <Sheet title={`${formatDay(props.date)} ${props.label}をいただきます`} onClose={props.onClose}>
      <Boundary>
        <StartMealForm {...props} />
      </Boundary>
    </Sheet>
  )
}

function StartMealForm(props: {
  date: string
  mealTagId: string
  plans: PlanEntry[]
  onClose: () => void
}) {
  const today = localToday()
  const me = createMemo(() => getMe())
  const activeMembers = createMemo(() => me().members.filter((m) => !m.archived))
  const [unchecked, setUnchecked] = createSignal<Record<string, Unchecked>>({})
  const [added, setAdded] = createSignal<Picked[]>([])
  const [adding, setAdding] = createSignal(false)
  const [choosingDay, setChoosingDay] = createSignal<string | null>(null)
  const [cooks, setCooks] = createSignal<string[]>(() => {
    const id = me().session.memberId
    return activeMembers().some((m) => m.id === id) ? [id] : []
  })
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const photos = usePhotos()

  const fateOf = (planId: string) => unchecked()[planId]
  const toggle = (planId: string) =>
    setUnchecked((prev) => {
      if (prev[planId]) {
        const { [planId]: _, ...rest } = prev
        return rest
      }
      return { ...prev, [planId]: { fate: 'move', to: firstMoveDay(props.date, today) } }
    })
  const setFate = (planId: string, fate: Unchecked) => setUnchecked((prev) => ({ ...prev, [planId]: fate }))
  const cookedPlans = () => props.plans.filter((p) => !fateOf(p.id))
  const makesMeal = () => cookedPlans().length + added().length > 0

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving() || photos.busy()) return
    setSaving(true)
    setError(null)
    const fates: PlanFate[] = props.plans.map((p) => {
      const f = fateOf(p.id)
      return f ? { planId: p.id, ...f } : { planId: p.id, fate: 'cooked' }
    })
    try {
      const result = await send(
        () =>
          client.api.meals.$post({
            json: { date: props.date, mealTagId: props.mealTagId, plans: fates, added: added().map((a) => a.ref), cooks: cooks() },
          }),
        { revalidate: false },
      )
      const keys = [...cookedPlans().map((p) => `plan:${p.id}`), ...added().map((a) => a.key)]
      await photos.upload(result.logIds.map((logId, i) => ({ key: keys[i]!, logId })))
      props.onClose()
      // 写真も送り終えてから読み直す
      revalidate()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit} data-start-meal>
      <section class="flex flex-col gap-2" aria-label="作ったもの">
        <h3 class="text-sm font-semibold text-stone-600">作ったものに印</h3>
        <ul class="flex flex-col gap-2">
          <For keyed={(p) => p.id} each={props.plans}>
            {(plan) => (
              <li class="flex flex-col gap-1 rounded-xl border border-stone-200 bg-white px-3 py-2" data-meal-plan={plan().id}>
                <button
                  type="button"
                  aria-pressed={fateOf(plan().id) ? 'false' : 'true'}
                  class="flex min-h-11 items-center gap-2 text-left"
                  onClick={() => toggle(plan().id)}
                >
                  <span
                    class={[
                      'flex size-6 shrink-0 items-center justify-center rounded-md border',
                      fateOf(plan().id) ? 'border-stone-300 bg-white' : 'border-brand-600 bg-brand-600 text-white',
                    ]}
                  >
                    <Show when={!fateOf(plan().id)}>
                      <Icon name="check" class="size-4" />
                    </Show>
                  </span>
                  <span class={['min-w-0 font-semibold break-words', fateOf(plan().id) ? 'text-stone-400 line-through' : '']}>
                    {dishLabel(plan().dishName)}
                  </span>
                </button>
                <Show
                  when={fateOf(plan().id)}
                  fallback={<PhotoSlot photos={photos} key={`plan:${plan().id}`} disabled={saving()} />}
                >
                  {(fate) => (
                    <div class="flex flex-col gap-2 pl-8" data-unchecked-fate={fate().fate}>
                      <div class="flex flex-wrap gap-2">
                        <button
                          type="button"
                          aria-pressed={fate().fate === 'move' ? 'true' : 'false'}
                          class={choice(fate().fate === 'move')}
                          onClick={() => setFate(plan().id, { fate: 'move', to: firstMoveDay(props.date, today) })}
                        >
                          別の日にずらす
                        </button>
                        <button
                          type="button"
                          aria-pressed={fate().fate === 'stop' ? 'true' : 'false'}
                          class={choice(fate().fate === 'stop')}
                          onClick={() => setFate(plan().id, { fate: 'stop' })}
                        >
                          やめる
                        </button>
                      </div>
                      <Show when={moveTo(fate())}>
                        {(to) => (
                          <>
                            <button
                              type="button"
                              class="min-h-11 self-start rounded-lg px-1 text-sm font-semibold text-brand-600"
                              onClick={() => setChoosingDay(choosingDay() === plan().id ? null : plan().id)}
                            >
                              {formatDay(to())}にずらす(日を選ぶ)
                            </button>
                            <Show when={choosingDay() === plan().id}>
                              <MoveDayPicker
                                value={to()}
                                onChange={(day) => setFate(plan().id, { fate: 'move', to: day })}
                              />
                            </Show>
                          </>
                        )}
                      </Show>
                    </div>
                  )}
                </Show>
              </li>
            )}
          </For>
          <AddedList
            added={added()}
            photos={photos}
            disabled={saving()}
            onRemove={(key) => {
              photos.drop(key)
              setAdded((prev) => prev.filter((a) => a.key !== key))
            }}
          />
        </ul>
        <Show
          when={adding()}
          fallback={
            <button
              type="button"
              class="flex min-h-11 items-center gap-1 self-start rounded-lg px-1 text-sm font-semibold text-brand-600"
              onClick={() => setAdding(true)}
            >
              <Icon name="plus" class="size-4" />
              予定にないものを作った
            </button>
          }
        >
          <DishPicker
            date={props.date}
            exclude={[...props.plans.map((p) => p.dishId), ...pickedDishIds(added())]}
            onPick={(picked) => {
              setAdded((prev) => (prev.some((a) => a.key === picked.key) ? prev : [...prev, picked]))
              setAdding(false)
            }}
          />
        </Show>
      </section>

      <Show when={makesMeal()}>
        <CooksPicker cooks={cooks()} onToggle={(id) => setCooks((prev) => toggleId(prev, id))} />
      </Show>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
      <button type="submit" disabled={saving() || photos.busy() !== null} class={primary}>
        {saving() ? '送っています…' : makesMeal() ? 'いただきます' : '作らなかった'}
      </button>
    </form>
  )
}

// いただきますのあとに料理を足す。作った人は、初めはその食事のほかの料理の作った人で、選び直せる
export function AddDishesSheet(props: {
  mealId: string
  date: string
  label: string
  exclude: string[]
  cooks: string[]
  onClose: () => void
}) {
  const [added, setAdded] = createSignal<Picked[]>([])
  const [cooks, setCooks] = createSignal<string[]>(() => props.cooks)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const photos = usePhotos()
  const save = async () => {
    if (saving() || added().length === 0) return
    setSaving(true)
    setError(null)
    try {
      const result = await send(
        () => client.api.meals[':id'].dishes.$post({ param: { id: props.mealId }, json: { added: added().map((a) => a.ref), cooks: cooks() } }),
        { revalidate: false },
      )
      await photos.upload(result.logIds.map((logId, i) => ({ key: added()[i]!.key, logId })))
      props.onClose()
      revalidate()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }
  return (
    <Sheet title={`${formatDay(props.date)} ${props.label}に料理を足す`} onClose={props.onClose}>
      <Boundary>
        <div class="flex flex-col gap-3">
          <ul class="flex flex-col gap-2">
            <AddedList
              added={added()}
              photos={photos}
              disabled={saving()}
              onRemove={(key) => {
                photos.drop(key)
                setAdded((prev) => prev.filter((a) => a.key !== key))
              }}
            />
          </ul>
          <DishPicker
            date={props.date}
            exclude={[...props.exclude, ...pickedDishIds(added())]}
            onPick={(picked) => setAdded((prev) => (prev.some((a) => a.key === picked.key) ? prev : [...prev, picked]))}
          />
          <Show when={added().length > 0}>
            <CooksPicker cooks={cooks()} onToggle={(id) => setCooks((prev) => toggleId(prev, id))} />
          </Show>
          <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
          <button type="button" disabled={saving() || added().length === 0 || photos.busy() !== null} class={primary} onClick={() => void save()}>
            {saving() ? '送っています…' : '足す'}
          </button>
        </div>
      </Boundary>
    </Sheet>
  )
}

// ごちそうさま(それぞれが自分の端末から)。その食事の料理ごとに、反応のタグとひとこと。どれも空のまま送れ、あとから直せる
export function FinishMealSheet(props: { mealId: string; title: string; onClose: () => void }) {
  return (
    <Sheet title={props.title} onClose={props.onClose}>
      <Boundary>
        <FinishMealForm mealId={props.mealId} onDone={props.onClose} />
      </Boundary>
    </Sheet>
  )
}

type Draft = { tagIds: string[]; comment: string }

function FinishMealForm(props: { mealId: string; onDone: () => void }) {
  const data = createMemo(() => getMeal(props.mealId))
  const me = createMemo(() => getMe())
  const myId = () => me().session.memberId
  const self = () => me().members.find((m) => m.id === myId())
  const mineOf = (log: LogEntry): Draft => ({
    tagIds: log.reactions.filter((r) => r.memberId === myId()).map((r) => r.tagId),
    comment: log.comments.find((c) => c.memberId === myId())?.comment ?? '',
  })
  const [drafts, setDrafts] = createSignal<Record<string, Draft>>({})
  const draftOf = (log: LogEntry) => drafts()[log.id] ?? mineOf(log)
  const edit = (log: LogEntry, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [log.id]: { ...draftOf(log), ...patch } }))
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const sent = () => data().meal.finishedBy.includes(myId())

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving()) return
    setSaving(true)
    setError(null)
    try {
      await send(() =>
        client.api.meals[':id'].finish.$put({
          param: { id: props.mealId },
          json: { items: data().logs.map((log) => ({ logId: log.id, ...draftOf(log) })) },
        }),
      )
      props.onDone()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit} data-finish-meal>
      <p class="text-sm text-stone-600">{self()?.name ?? 'あなた'}の分です。どれも空のまま送れます</p>
      <For keyed={(l) => l.id} each={data().logs}>
        {(log) => (
          <section class="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-3" data-finish-log={log().id}>
            <div class="flex items-center gap-3">
              <Show when={log().photoKey}>
                {(key) => <PhotoThumb photoKey={key()} alt={dishLabel(log().dishName)} class="size-12 rounded-lg" />}
              </Show>
              <h3 class="min-w-0 font-semibold break-words">{dishLabel(log().dishName)}</h3>
            </div>
            <ReactionFields
              who={self()?.name ?? 'あなた'}
              tagIds={draftOf(log()).tagIds}
              onTags={(tagIds) => edit(log(), { tagIds })}
              comment={draftOf(log()).comment}
              onComment={(comment) => edit(log(), { comment })}
              commentLabel="ひとこと"
            />
          </section>
        )}
      </For>
      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
      <button type="submit" disabled={saving()} class={primary}>
        {saving() ? '送っています…' : sent() ? 'ごちそうさまを直す' : 'ごちそうさま'}
      </button>
    </form>
  )
}
