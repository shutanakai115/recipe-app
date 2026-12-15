import { Show, createSignal, onSettled, untrack } from 'solid-js'
import { INGREDIENT_TEXT_MAX, type ReadFailure, needsReading, splitIngredientText } from '~/lib/ingredient-reading'
import { READS_PER_DAY } from '~/lib/read-quota'
import type { Ingredient } from '~/lib/ingredients'
import { askIngredientModel } from '../api'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

const FAILURE_NOTES: Record<ReadFailure, string> = {
  tooLong: `一度に読めるのは${INGREDIENT_TEXT_MAX}文字までです。材料のところだけにしてください`,
  minuteLimit: '続けて読みすぎました。1分ほど待ってから、もう一度押してください',
  dayLimit: `今日 AI で読める回数(${READS_PER_DAY}回)を使い切りました。明日また使えます。それまでは材料の欄に1行ずつ入れてください`,
  failed: 'いまは AI で読めませんでした。少したってからもう一度押すか、材料の欄に1行ずつ入れてください',
  unreadable: 'いまは AI で読めませんでした。少したってからもう一度押すか、材料の欄に1行ずつ入れてください',
  ungrounded: 'いまは AI で読めませんでした。少したってからもう一度押すか、材料の欄に1行ずつ入れてください',
}

export type ReadRows = { ingredients: Ingredient[]; fromText: string[]; discarded: string[]; byAi: boolean }

export function IngredientReadSheet(props: {
  text: string
  readNow: boolean
  onAdd: (read: ReadRows) => void
  onClose: () => void
}) {
  const initial = untrack(() => ({ text: props.text, readNow: props.readNow }))
  const [text, setText] = createSignal(initial.text)
  const [reading, setReading] = createSignal(false)
  const [note, setNote] = createSignal<string | null>(null)
  const [usedUp, setUsedUp] = createSignal(false)

  const read = async () => {
    if (reading() || !text().trim()) return
    setNote(null)
    setReading(true)
    const result = await splitIngredientText(text(), askIngredientModel)
    setReading(false)
    if (!result.ok) {
      setUsedUp(result.reason === 'dayLimit')
      return setNote(FAILURE_NOTES[result.reason])
    }
    if (result.ingredients.length === 0) return setNote('材料が見つかりませんでした。材料のところが入っているか確かめてください')
    props.onAdd({ ...result, byAi: needsReading(text()) })
    props.onClose()
  }

  onSettled(() => {
    if (initial.readNow) void read()
  })

  return (
    <Sheet title="材料をまとめて読み取る" onClose={props.onClose}>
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
            disabled={!text().trim() || usedUp()}
            class="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 font-semibold text-white active:bg-brand-600 disabled:bg-stone-300"
            onClick={() => void read()}
          >
            <Icon name="sparkles" class="size-4" />
            {usedUp() ? '今日はもう AI で読めません' : note() ? 'もう一度読み取る' : 'AI で読み取る'}
          </button>
        </Show>
      </div>
    </Sheet>
  )
}
