import { Errored, For, Loading, Show, createMemo, createSignal, flush } from 'solid-js'
import { type KnownIngredient, suggestIngredients } from '~/lib/ingredient-catalog'
import { INGREDIENT_TEXT_MAX, needsReading } from '~/lib/ingredient-reading'
import { type IngredientRow, ingredientToRow, parseIngredientText } from '~/lib/ingredients'
import { getIngredientCatalog, readIngredientsFromText } from '../api'
import { Icon } from './Icon'

const cell =
  'min-h-11 min-w-0 rounded-lg border border-stone-300 bg-white px-2 text-base outline-none focus:border-brand-500'

// 材料の入力。下の欄に1行ずつ打つ(「豚バラ肉 200g」)と、名前・量・単位に分けて上の表に足す。
// 何行も貼った・1行に並べた・文章のときは、サーバーの LLM に読ませる(レシピの材料欄や SNS の説明文から貼ったもの)。分けた結果は表で直せる。
// 名前を打っている間は、その家で前に使った材料を候補に出す。押すと名前と単位を表に足し、量の欄へ移る
export function IngredientEditor(props: { rows: IngredientRow[]; onChange: (rows: IngredientRow[]) => void }) {
  const [line, setLine] = createSignal('')
  const [reading, setReading] = createSignal(false)
  const [readNote, setReadNote] = createSignal<string | null>(null)
  // LLM が読めなかった文。何行も貼った文は1行の入力欄に戻せないので、ここに持って「もう一度読む」で使う
  const [unread, setUnread] = createSignal<string | null>(null)
  let root: HTMLDivElement | undefined

  const pick = (known: KnownIngredient) => {
    props.onChange([...props.rows, { name: known.name, amount: '', unit: known.unit ?? '' }])
    setLine('')
    flush()
    root?.querySelector<HTMLInputElement>('[data-ingredient-row]:last-child input[inputmode="decimal"]')?.focus()
  }

  const addText = async (text: string) => {
    if (reading() || !text.trim()) return
    setReadNote(null)
    setUnread(null)
    const parsed = parseIngredientText(text)
    if (needsReading(text)) {
      if (text.length > INGREDIENT_TEXT_MAX) return setReadNote(`一度に読めるのは${INGREDIENT_TEXT_MAX}文字までです。材料のところだけにしてください`)
      setReading(true)
      const read = await readIngredientsFromText(text)
      setReading(false)
      if (!read) {
        setUnread(text)
        return setReadNote('いまは自動で分けられませんでした。少したってからもう一度読むか、1行に1つずつ入れてください')
      }
      if (read.ingredients.length === 0) return setReadNote('材料が見つかりませんでした。1行ずつ入れてみてください')
      props.onChange([...props.rows, ...read.ingredients.map(ingredientToRow)])
      setLine(read.leftover)
      if (read.dropped.length > 0) {
        setReadNote(`${read.dropped.join('、')}は文と合わなかったので足していません。入力欄を直して足してください`)
      }
      return
    }
    if (parsed.length === 0) return
    props.onChange([...props.rows, ...parsed.map(ingredientToRow)])
    setLine('')
  }

  const update = (index: number, patch: Partial<IngredientRow>) =>
    props.onChange(props.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))

  const remove = (index: number) => props.onChange(props.rows.filter((_, i) => i !== index))

  return (
    <div class="flex flex-col gap-2" ref={(el) => (root = el)}>
      <Show when={props.rows.length > 0}>
        <div class="grid grid-cols-[1fr_4.75rem_4.25rem_2.75rem] gap-1.5 text-xs text-stone-500" aria-hidden="true">
          <span>名前</span>
          <span>量</span>
          <span>単位</span>
          <span />
        </div>
        <ul class="flex flex-col gap-1.5" aria-label="材料">
          <For each={props.rows} keyed={false}>
            {(row, i) => (
              <li class="grid grid-cols-[1fr_4.75rem_4.25rem_2.75rem] items-center gap-1.5" data-ingredient-row>
                <input
                  aria-label={`${i + 1}行目の名前`}
                  class={cell}
                  value={row().name}
                  onInput={(e) => update(i, { name: e.currentTarget.value })}
                />
                <input
                  aria-label={`${i + 1}行目の量`}
                  inputmode="decimal"
                  placeholder="—"
                  class={[cell, 'text-right tabular-nums']}
                  value={row().amount}
                  onInput={(e) => update(i, { amount: e.currentTarget.value })}
                />
                <input
                  aria-label={`${i + 1}行目の単位`}
                  class={cell}
                  value={row().unit}
                  onInput={(e) => update(i, { unit: e.currentTarget.value })}
                />
                <button
                  type="button"
                  aria-label={`${row().name || `${i + 1}行目`}を消す`}
                  class="flex size-11 items-center justify-center rounded-lg text-lg text-stone-400 active:bg-stone-100"
                  onClick={() => remove(i)}
                >
                  <Icon name="x" class="size-5" />
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <div class="flex gap-2">
        <input
          aria-label="材料を1行ずつ入れる"
          placeholder="例: 豚バラ肉 200g・醤油 大さじ2"
          autocomplete="off"
          enterkeyhint="enter"
          class="min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500"
          value={line()}
          onInput={(e) => setLine(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.isComposing) return
            e.preventDefault()
            void addText(line())
          }}
          onPaste={(e) => {
            const text = e.clipboardData?.getData('text') ?? ''
            if (!text.includes('\n')) return
            e.preventDefault()
            void addText(text)
          }}
        />
        <button
          type="button"
          disabled={!line().trim() || reading()}
          class="min-h-11 shrink-0 rounded-xl border border-brand-500 px-4 text-sm font-semibold text-brand-600 active:bg-brand-50 disabled:border-stone-300 disabled:text-stone-400"
          onClick={() => void addText(line())}
        >
          足す
        </button>
      </div>
      <Show when={reading()}>
        <p class="text-xs text-stone-500" role="status">
          材料を読んでいます…
        </p>
      </Show>
      <Show when={readNote()}>
        {(note) => (
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1 text-xs text-amber-800" role="status">
              {note()}
            </p>
            <Show when={unread()}>
              {(text) => (
                <button
                  type="button"
                  disabled={reading()}
                  class="min-h-11 shrink-0 rounded-xl border border-stone-300 px-3 text-sm text-stone-700 active:bg-stone-100 disabled:text-stone-400"
                  onClick={() => void addText(text())}
                >
                  もう一度読む
                </button>
              )}
            </Show>
          </div>
        )}
      </Show>
      <Errored fallback={null}>
        <Loading fallback={null}>
          <Suggestions typed={line()} listed={props.rows.map((r) => r.name)} onPick={pick} />
        </Loading>
      </Errored>
      <p class="text-xs text-stone-500">1行ずつ入れると名前・量・単位に分けます。レシピの材料欄や説明文をまとめて貼ってもかまいません</p>
    </div>
  )
}

function Suggestions(props: { typed: string; listed: string[]; onPick: (known: KnownIngredient) => void }) {
  const catalog = createMemo(() => getIngredientCatalog())
  const shown = createMemo(() => suggestIngredients(catalog().ingredients, props.typed, props.listed))
  return (
    <Show when={shown().length > 0}>
      <ul class="flex flex-wrap gap-1.5" aria-label="前に使った材料">
        <For keyed={(k) => `${k.name}\u0001${k.unit ?? ''}`} each={shown()}>
          {(known) => (
            <li>
              <button
                type="button"
                class="flex min-h-11 items-center gap-1.5 rounded-full border border-brand-500 bg-white px-3 text-sm active:bg-brand-50"
                data-ingredient-suggestion={known().name}
                onClick={() => props.onPick(known())}
              >
                <span class="font-medium text-stone-800">{known().name}</span>
                <Show when={known().unit}>
                  <span class="text-xs text-stone-500">{known().unit}</span>
                </Show>
              </button>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}
