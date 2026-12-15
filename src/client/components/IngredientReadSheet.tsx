import { For, Show, createSignal, onSettled, untrack } from 'solid-js'
import { INGREDIENT_TEXT_MAX, splitIngredientText } from '~/lib/ingredient-reading'
import { type Ingredient, amountLabel } from '~/lib/ingredients'
import { askIngredientModel } from '../api'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

type Review = { ingredients: Ingredient[]; dropped: string[]; leftover: string }

export function IngredientReadSheet(props: {
  text: string
  readNow: boolean
  onAdd: (ingredients: Ingredient[], leftover: string) => void
  onClose: () => void
}) {
  const initial = untrack(() => ({ text: props.text, readNow: props.readNow }))
  const [text, setText] = createSignal(initial.text)
  const [reading, setReading] = createSignal(false)
  const [note, setNote] = createSignal<string | null>(null)
  const [review, setReview] = createSignal<Review | null>(null)
  const [skipped, setSkipped] = createSignal<ReadonlySet<number>>(new Set())

  const read = async () => {
    if (reading() || !text().trim()) return
    setNote(null)
    setReading(true)
    const result = await splitIngredientText(text(), askIngredientModel)
    setReading(false)
    if (!result.ok) {
      return setNote(
        result.reason === 'tooLong'
          ? `一度に読めるのは${INGREDIENT_TEXT_MAX}文字までです。材料のところだけにしてください`
          : 'いまは AI で読めませんでした。少したってからもう一度押すか、材料の欄に1行ずつ入れてください',
      )
    }
    if (result.ingredients.length === 0) return setNote('材料が見つかりませんでした。材料のところが入っているか確かめてください')
    setSkipped(new Set<number>())
    setReview(result)
  }

  onSettled(() => {
    if (initial.readNow) void read()
  })

  const toggle = (index: number) =>
    setSkipped((prev) => {
      const next = new Set(prev)
      if (!next.delete(index)) next.add(index)
      return next
    })
  const picked = () => review()?.ingredients.filter((_, i) => !skipped().has(i)) ?? []

  return (
    <Sheet title="材料をまとめて読み取る" onClose={props.onClose}>
      <Show
        when={review()}
        fallback={
          <div class="flex flex-col gap-2">
            <textarea
              id="ingredient-read-text"
              aria-label="読み取る文"
              rows="8"
              placeholder={'例:\n豚バラ肉 200g\nしょうゆ・みりん 各大さじ2\n\nレシピの材料欄やインスタの説明文をそのまま貼れます'}
              disabled={reading()}
              class="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500 disabled:text-stone-400"
              value={text()}
              onInput={(e) => setText(e.currentTarget.value)}
            />
            <p class="text-xs text-stone-500">
              見出し・作り方・ハッシュタグが混じっていてもかまいません。AI が材料だけを名前・量・単位に分けます
            </p>
            <Show when={note()}>
              {(message) => (
                <p class="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800" role="status">
                  {message()}
                </p>
              )}
            </Show>
            <Show
              when={!reading()}
              fallback={
                <p class="flex min-h-11 items-center justify-center gap-2 text-sm font-semibold text-violet-700" role="status">
                  <Icon name="sparkles" class="size-4 animate-pulse motion-reduce:animate-none" />
                  AI が材料を分けています…
                </p>
              }
            >
              <button
                type="button"
                disabled={!text().trim()}
                class="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 font-semibold text-white active:bg-brand-600 disabled:bg-stone-300"
                onClick={() => void read()}
              >
                <Icon name="sparkles" class="size-4" />
                {note() ? 'もう一度読み取る' : 'AI で読み取る'}
              </button>
            </Show>
          </div>
        }
      >
        {(found) => (
          <div class="flex flex-col gap-2">
            <p class="flex items-center gap-1.5 text-sm font-semibold text-violet-700">
              <Icon name="sparkles" class="size-4" />
              読み取った材料 {found().ingredients.length}件。足すものを確かめてください
            </p>
            <ul class="flex flex-col gap-1.5" aria-label="読み取った材料">
              <For each={found().ingredients}>
                {(ingredient, i) => (
                  <li>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={skipped().has(i()) ? 'false' : 'true'}
                      class="flex min-h-11 w-full items-center gap-3 rounded-lg border border-stone-200 bg-white px-3 text-left active:bg-stone-50"
                      onClick={() => toggle(i())}
                    >
                      <span
                        class={[
                          'flex size-5 shrink-0 items-center justify-center rounded border',
                          skipped().has(i()) ? 'border-stone-300 bg-white' : 'border-brand-500 bg-brand-500 text-white',
                        ]}
                      >
                        <Show when={!skipped().has(i())}>
                          <Icon name="check" class="size-4" />
                        </Show>
                      </span>
                      <span class={['min-w-0 flex-1 truncate', skipped().has(i()) && 'text-stone-400 line-through']}>
                        {ingredient.name}
                      </span>
                      <span class="shrink-0 tabular-nums text-stone-600">
                        {amountLabel(ingredient.amount, ingredient.unit)}
                      </span>
                    </button>
                  </li>
                )}
              </For>
            </ul>
            <Show when={found().dropped.length > 0}>
              <div class="rounded-lg border border-dashed border-amber-400 px-3 py-2 text-sm text-amber-800" role="status">
                <p>{found().dropped.join('、')}は、AI の答えが文と合わなかったので外しました</p>
                <Show when={found().leftover}>
                  {(leftover) => <p class="mt-1 text-xs">「{leftover()}」は足したあと材料の欄に戻すので、直して足してください</p>}
                </Show>
              </div>
            </Show>
            <div class="flex gap-2">
              <button
                type="button"
                class="min-h-11 shrink-0 rounded-xl border border-stone-300 px-4 text-sm text-stone-700 active:bg-stone-100"
                onClick={() => setReview(null)}
              >
                文を直す
              </button>
              <button
                type="button"
                disabled={picked().length === 0 && !found().leftover}
                class="min-h-11 flex-1 rounded-xl bg-brand-500 px-4 font-semibold text-white active:bg-brand-600 disabled:bg-stone-300"
                onClick={() => {
                  props.onAdd(picked(), found().leftover)
                  props.onClose()
                }}
              >
                {picked().length}件を足す
              </button>
            </div>
          </div>
        )}
      </Show>
    </Sheet>
  )
}
