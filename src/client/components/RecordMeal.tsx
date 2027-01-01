import { revalidate } from '@solidjs/router'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { monthOf } from '~/lib/calendar'
import { localToday } from '~/lib/dates'
import { dishLabel } from '~/lib/dishes'
import { MEAL_SLOT_NAMES, type MealSlot } from '~/lib/meal-slots'
import type { PlanFate } from '~/lib/meals'
import { dishRefOf, recordStep } from '~/lib/record'
import { foldKana } from '~/lib/search'
import { client, errorMessage, getDays, getDishes, send } from '../api'
import { forgetCooking } from '../cooking-log'
import { Button } from './Button'
import { BOX, ERROR, FIELD, HINT, LABEL, LIST, toggleChip } from './looks'
import { CooksPicker, type Fate, FateChoice, useCooks, usePhotos } from './MealSheets'
import { PhotoPicker } from './Photo'

const PHOTO = 'record'
const NAMES_SHOWN = 4

export function RecordMeal(props: { date: string; meal: MealSlot; onDone: (name: string) => void }) {
  const today = localToday()
  const days = createMemo(() => getDays(monthOf(props.date)))
  const dishes = createMemo(() => getDishes({}))
  const [name, setName] = createSignal('')
  const [fates, setFates] = createSignal<Record<string, Fate>>({})
  const [cooks, toggleCook] = useCooks()
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const photos = usePhotos()

  const ref = createMemo(() => dishRefOf(name(), dishes().dishes))
  const knownId = () => {
    const now = ref()
    return now && 'dishId' in now ? now.dishId : null
  }
  const step = createMemo(() => recordStep({ date: props.date, meal: props.meal }, knownId(), days(), today))
  const asked = () => {
    const now = step()
    return now.kind === 'start' ? now.ask : []
  }
  const isNew = () => ref() !== null && knownId() === null
  const names = createMemo(() => {
    const word = foldKana(name().trim())
    if (!word || !isNew()) return []
    return dishes()
      .dishes.filter((d) => foldKana(d.name).includes(word))
      .slice(0, NAMES_SHOWN)
  })
  const ready = () =>
    ref() !== null && ['add', 'start'].includes(step().kind) && asked().every((p) => fates()[p.id] !== undefined)
  const setFate = (planId: string, fate: Fate) => setFates((prev) => ({ ...prev, [planId]: fate }))

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    const dish = ref()
    const now = step()
    if (saving() || photos.busy() || !ready() || !dish) return
    if (now.kind !== 'add' && now.kind !== 'start') return
    setSaving(true)
    setError(null)
    const { date, meal } = props
    const label = name().trim()
    try {
      let logId: string
      if (now.kind === 'add') {
        const result = await send(
          () => client.api.meals[':id'].dishes.$post({ param: { id: now.mealId }, json: { added: [dish], cooks: cooks() } }),
          { revalidate: false },
        )
        logId = result.logIds[0]!
      } else {
        const planned: PlanFate[] = now.planned ? [{ planId: now.planned.id, fate: 'cooked' }] : []
        const plans = [...planned, ...now.ask.map((p): PlanFate => ({ planId: p.id, ...fates()[p.id]! }))]
        const result = await send(
          () =>
            client.api.meals.$post({
              json: { date, meal, plans, added: now.planned ? [] : [dish], cooks: cooks() },
            }),
          { revalidate: false },
        )
        logId = now.planned ? result.logIds[0]! : result.logIds.at(-1)!
        forgetCooking(date, meal)
      }
      await photos.upload([{ key: PHOTO, logId }])
      props.onDone(label)
      revalidate()
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-4" onSubmit={submit} data-record-meal>
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          <span class={LABEL}>料理名</span>
          <input
            maxlength={100}
            placeholder="例: 焼きそば"
            autocomplete="off"
            class={FIELD}
            value={name()}
            onInput={(e) => setName(e.currentTarget.value)}
          />
        </label>
        <Show when={names().length > 0}>
          <ul class={LIST} aria-label="一覧にある料理">
            <For keyed={(d) => d.id} each={names()}>
              {(dish) => (
                <li>
                  <button
                    type="button"
                    class="flex min-h-11 w-full items-center px-3 py-2 text-left font-black active:bg-wall"
                    onClick={() => setName(dish().name)}
                  >
                    <span class="min-w-0 truncate">{dish().name}</span>
                  </button>
                </li>
              )}
            </For>
          </ul>
        </Show>
        <Show when={isNew()}>
          <p class={HINT}>新しい料理として、料理の一覧にも入ります</p>
        </Show>
      </div>

      <div class="flex flex-col gap-1">
        <span class={LABEL}>写真(なくてもよい)</span>
        <Show
          when={photos.photos()[PHOTO]}
          fallback={
            <PhotoPicker
              class="h-24 w-full justify-center rounded-xl border-2 border-dashed border-ink/55 bg-wall active:brightness-95"
              label={photos.busy() ? '縮小しています…' : '写真を撮る・選ぶ'}
              disabled={saving() || photos.busy() !== null}
              onPick={(file) => void photos.pick(PHOTO, file)}
            />
          }
        >
          {(photo) => (
            <>
              <img src={photo().preview} alt="作った料理の写真" class="h-44 w-full rounded-xl border-2 border-ink bg-wall object-cover" />
              <div class="flex gap-1">
                <PhotoPicker
                  label={photos.busy() ? '縮小しています…' : '写真を差し替える'}
                  disabled={saving() || photos.busy() !== null}
                  onPick={(file) => void photos.pick(PHOTO, file)}
                />
                <button
                  type="button"
                  disabled={saving()}
                  class="min-h-11 rounded-full px-2 text-sm font-black text-accent active:bg-accent/10"
                  onClick={() => photos.drop(PHOTO)}
                >
                  写真を外す
                </button>
              </div>
            </>
          )}
        </Show>
      </div>

      <Show when={asked().length > 0}>
        <section class="flex flex-col gap-2" aria-label="残っている予定">
          <h3 class={LABEL}>{MEAL_SLOT_NAMES[props.meal]}に残っている予定はどうしますか</h3>
          <For keyed={(p) => p.id} each={asked()}>
            {(plan) => (
              <div class={[BOX, 'flex flex-col gap-2 p-3']} role="group" aria-label={dishLabel(plan().dishName)}>
                <p class="font-black break-words">{dishLabel(plan().dishName)}</p>
                <FateChoice date={props.date} fate={fates()[plan().id]} onChange={(fate) => setFate(plan().id, fate)}>
                  <button
                    type="button"
                    aria-pressed={fates()[plan().id]?.fate === 'cooked' ? 'true' : 'false'}
                    class={toggleChip(fates()[plan().id]?.fate === 'cooked')}
                    onClick={() => setFate(plan().id, { fate: 'cooked' })}
                  >
                    これも作った
                  </button>
                </FateChoice>
              </div>
            )}
          </For>
        </section>
      </Show>

      <CooksPicker cooks={cooks()} onToggle={toggleCook} />

      <Show when={!saving() && step().kind === 'already'}>
        <p class={ERROR}>「{name().trim()}」は、この{MEAL_SLOT_NAMES[props.meal]}にもう記録してあります</p>
      </Show>
      <Show when={step().kind === 'later'}>
        <p class={ERROR}>明日からの食事は、その日になってから記録します</p>
      </Show>
      <Show when={error()}>{(message) => <p class={ERROR}>{message()}</p>}</Show>
      <Button type="submit" variant="primary" size="lg" disabled={saving() || photos.busy() !== null || !ready()}>
        {saving() ? '送っています…' : '記録する'}
      </Button>
    </form>
  )
}
