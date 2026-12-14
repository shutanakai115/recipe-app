import { Show, createMemo, createSignal } from 'solid-js'
import type { DishRequest } from '~/lib/dishes'
import { type Ingredient, type IngredientRow, ingredientToRow, rowsToIngredients } from '~/lib/ingredients'
import { linkFromText, normalizeLink } from '~/lib/link'
import { errorMessage } from '../api'
import { IngredientEditor } from './IngredientEditor'
import { LinkBadge } from './LinkBadge'
import { ServingsStepper } from './Sheet'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

export type DishFormValues = {
  name: string
  referenceUrl: string | null
  servings: number
  ingredients: Ingredient[]
  memo: string | null
}

// 料理の登録と編集の入力。リンクはボタンでコピーしたものを貼れる(押したときにだけクリップボードを読む)
export function DishForm(props: {
  initial: DishFormValues
  submitLabel: string
  onSubmit: (dish: DishRequest) => Promise<unknown>
}) {
  const [url, setUrl] = createSignal(() => props.initial.referenceUrl ?? '')
  const [name, setName] = createSignal(() => props.initial.name)
  const [servings, setServings] = createSignal(() => props.initial.servings)
  const [rows, setRows] = createSignal<IngredientRow[]>(() => props.initial.ingredients.map(ingredientToRow))
  const [memo, setMemo] = createSignal(() => props.initial.memo ?? '')
  const [pasteNote, setPasteNote] = createSignal<string | null>(null)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const link = createMemo(() => (url().trim() ? normalizeLink(url()) : null))
  const linkUrl = () => {
    const l = link()
    return l?.ok ? l.url : null
  }
  const linkError = () => {
    const l = link()
    return l && !l.ok ? l.error : null
  }

  const pasteLink = async () => {
    setPasteNote(null)
    let text: string
    try {
      text = await navigator.clipboard.readText()
    } catch {
      setPasteNote('クリップボードを読めませんでした。下の欄を長押しして貼り付けてください')
      return
    }
    const found = linkFromText(text)
    if (!found) {
      setPasteNote('コピーした中にリンクがありませんでした。リンクをコピーしてからもう一度押してください')
      return
    }
    setUrl(found.url)
    if (!name().trim() && found.title) setName(found.title)
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving()) return
    const ingredients = rowsToIngredients(rows())
    if (!ingredients.ok) return setError(ingredients.error)
    setSaving(true)
    setError(null)
    try {
      await props.onSubmit({
        name: name(),
        referenceUrl: url(),
        servings: servings(),
        ingredients: ingredients.value,
        memo: memo(),
      })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form class="flex flex-col gap-5" onSubmit={submit}>
      <div class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">参考リンク</span>
        <button
          type="button"
          class="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-brand-500 bg-brand-50 font-semibold text-brand-700 active:bg-brand-100"
          onClick={() => void pasteLink()}
        >
          コピーしたリンクを貼る
        </button>
        <Show when={pasteNote()}>{(note) => <p class="text-xs text-amber-800">{note()}</p>}</Show>
        <input
          type="url"
          inputmode="url"
          aria-label="参考リンク"
          placeholder="https://"
          class={inputClass}
          value={url()}
          onInput={(e) => setUrl(e.currentTarget.value)}
        />
        <Show when={linkUrl()}>
          {(u) => (
            <div data-link-kind>
              <LinkBadge url={u()} />
            </div>
          )}
        </Show>
        <Show when={linkError()}>{(message) => <p class="text-xs text-red-600">{message()}</p>}</Show>
      </div>

      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">料理名(リンクがあれば、あとでもよい)</span>
        <input
          maxlength={100}
          placeholder="例: 回鍋肉"
          class={inputClass}
          value={name()}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </label>

      <div class="flex items-center justify-between gap-2">
        <span class="text-sm font-medium text-stone-600">何人分のレシピ</span>
        <ServingsStepper value={servings()} onChange={setServings} label="何人分のレシピ" />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">材料({servings()}人分。あとからでもよい)</span>
        <IngredientEditor rows={rows()} onChange={setRows} />
      </div>

      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">メモ</span>
        <textarea rows={3} class={inputClass} value={memo()} onInput={(e) => setMemo(e.currentTarget.value)} />
      </label>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

      <button
        type="submit"
        disabled={saving() || (!name().trim() && !url().trim())}
        class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
      >
        {saving() ? '保存中…' : props.submitLabel}
      </button>
    </form>
  )
}
