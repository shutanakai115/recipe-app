import { Errored, For, Loading, Show, createMemo, createSignal, flush } from 'solid-js'
import { type KnownIngredient, suggestIngredients } from '~/lib/ingredient-catalog'
import { needsReading, splitIngredientText } from '~/lib/ingredient-reading'
import { type Ingredient, type IngredientRow, ingredientToRow } from '~/lib/ingredients'
import { getIngredientCatalog } from '../api'
import { Button } from './Button'
import { Icon } from './Icon'
import { IngredientReadSheet, type ReadRows } from './IngredientReadSheet'
import { FIELD, HINT, NOTE } from './looks'

const cell =
  'min-h-11 min-w-0 rounded-lg border-2 border-ink bg-surface px-2 text-base font-bold text-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent'

export function IngredientEditor(props: { rows: IngredientRow[]; onChange: (rows: IngredientRow[]) => void }) {
  const [line, setLine] = createSignal('')
  const [sheet, setSheet] = createSignal<{ text: string; readNow: boolean } | null>(null)
  const [readNote, setReadNote] = createSignal<string | null>(null)
  let root: HTMLDivElement | undefined

  const pick = (known: KnownIngredient) => {
    props.onChange([...props.rows, { name: known.name, amount: '', unit: known.unit ?? '' }])
    setLine('')
    flush()
    root?.querySelector<HTMLInputElement>('[data-ingredient-row]:last-child input[inputmode="decimal"]')?.focus()
  }

  const addRows = (ingredients: Ingredient[]) => props.onChange([...props.rows, ...ingredients.map(ingredientToRow)])

  const addRead = (read: ReadRows) => {
    addRows(read.ingredients)
    const notes = [
      read.byAi && `AI で${read.ingredients.length}件足しました。量を確かめてください`,
      read.fromText.length > 0 && `${read.fromText.join('、')}は AI の答えが文と合わなかったので、文のとおりに入れました`,
      read.discarded.length > 0 && `${read.discarded.join('、')}は文に無かったので入れていません`,
    ].filter((n) => typeof n === 'string')
    setReadNote(notes.length > 0 ? `${notes.join('。')}。` : null)
  }

  const addText = async (text: string) => {
    if (!text.trim()) return
    setReadNote(null)
    if (needsReading(text)) {
      setLine('')
      return setSheet({ text, readNow: true })
    }
    const read = await splitIngredientText(text, null)
    if (!read.ok || read.ingredients.length === 0) return
    addRows(read.ingredients)
    setLine('')
  }

  const update = (index: number, patch: Partial<IngredientRow>) =>
    props.onChange(props.rows.map((row, i) => (i === index ? { ...row, ...patch } : row)))

  const remove = (index: number) => props.onChange(props.rows.filter((_, i) => i !== index))

  return (
    <div class="flex flex-col gap-2" ref={(el) => (root = el)}>
      <Show when={props.rows.length > 0}>
        <div class="grid grid-cols-[1fr_4.75rem_4.25rem_2.75rem] gap-1.5 text-xs font-black text-ink/60" aria-hidden="true">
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
                  class="flex size-11 items-center justify-center rounded-full text-ink/55 active:bg-ink/10"
                  onClick={() => remove(i)}
                >
                  <Icon name="x" class="size-5" />
                </button>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Button variant="dashed" class="bg-wall" onClick={() => setSheet({ text: '', readNow: false })}>
        <Icon name="sparkles" class="size-4" />
        レシピの材料をまとめて貼って読み取る
      </Button>
      <p class={[HINT, '-mt-1']}>材料欄やインスタの説明文をそのまま貼ると、AI が名前・量・単位に分けます</p>
      <div class="flex gap-2">
        <input
          aria-label="材料を1行ずつ入れる"
          placeholder="1つずつ入れる(例: 豚バラ肉 200g)"
          autocomplete="off"
          enterkeyhint="enter"
          class={[FIELD, 'min-h-11']}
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
            setSheet({ text, readNow: true })
          }}
        />
        <Button class="shrink-0" disabled={!line().trim()} onClick={() => void addText(line())}>
          足す
        </Button>
      </div>
      <Show when={readNote()}>
        {(note) => (
          <p class={[NOTE, 'flex items-start gap-1.5']} role="status">
            <Icon name="sparkles" class="mt-0.5 size-4" />
            <span class="min-w-0 flex-1">{note()}</span>
          </p>
        )}
      </Show>
      <Show when={sheet()}>
        {(open) => (
          <IngredientReadSheet
            text={open().text}
            readNow={open().readNow}
            onAdd={addRead}
            onClose={() => setSheet(null)}
          />
        )}
      </Show>
      <Errored fallback={null}>
        <Loading fallback={null}>
          <Suggestions typed={line()} listed={props.rows.map((r) => r.name)} onPick={pick} />
        </Loading>
      </Errored>
      <p class={HINT}>1行ずつ入れると名前・量・単位に分けます</p>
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
                class="flex min-h-11 items-center gap-1.5 rounded-full border-2 border-ink bg-surface px-3 text-sm active:brightness-95"
                data-ingredient-suggestion={known().name}
                onClick={() => props.onPick(known())}
              >
                <span class="font-black text-ink">{known().name}</span>
                <Show when={known().unit}>
                  <span class="text-xs font-bold text-ink/60">{known().unit}</span>
                </Show>
              </button>
            </li>
          )}
        </For>
      </ul>
    </Show>
  )
}
