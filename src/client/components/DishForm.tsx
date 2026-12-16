import { Errored, For, Loading, Show, createMemo, createSignal, onSettled, untrack } from 'solid-js'
import { type DishDraft, EMPTY_DRAFT, fillDraft, findRegistered, photoCrop } from '~/lib/dish-draft'
import { type DishRequest, dishLabel } from '~/lib/dishes'
import { type Ingredient, type IngredientRow, ingredientToRow, rowsToIngredients } from '~/lib/ingredients'
import { linkFromText, normalizeLink } from '~/lib/link'
import { photoUrl } from '~/lib/photos'
import { errorMessage, getDishes, importImage, importRecipe } from '../api'
import { type ResizedPhoto, resizePhoto } from '../photo-upload'
import { Boundary } from './Boundary'
import { IngredientEditor } from './IngredientEditor'
import { LinkBadge } from './LinkBadge'
import { PhotoPicker } from './Photo'
import { ServingsStepper } from './Sheet'
import { TagPicker } from './Tags'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

export type DishFormValues = {
  name: string
  referenceUrl: string | null
  servings: number
  ingredients: Ingredient[]
  memo: string | null
  ownPhotoKey: string | null
  tagIds: string[]
}

export type PhotoChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; photo: ResizedPhoto }

type PhotoState = PhotoChange & { preview?: string }

const IMPORT_DELAY_MS = 600

export function DishForm(props: {
  initial: DishFormValues
  submitLabel: string
  importInitialLink?: boolean
  pasteLabel?: string
  onOpenRegistered?: (id: string) => void
  onSubmit: (dish: DishRequest, photo: PhotoChange) => Promise<unknown>
}) {
  const [url, setUrl] = createSignal(() => props.initial.referenceUrl ?? '')
  const [name, setName] = createSignal(() => props.initial.name)
  const [servings, setServings] = createSignal(() => props.initial.servings)
  const [rows, setRows] = createSignal<IngredientRow[]>(() => props.initial.ingredients.map(ingredientToRow))
  const [memo, setMemo] = createSignal(() => props.initial.memo ?? '')
  const [tagIds, setTagIds] = createSignal<string[]>(() => props.initial.tagIds)
  const [photo, setPhoto] = createSignal<PhotoState>({ kind: 'keep' })
  const [photoBusy, setPhotoBusy] = createSignal(false)
  const [pasteNote, setPasteNote] = createSignal<string | null>(null)
  const [importing, setImporting] = createSignal(false)
  const [importNote, setImportNote] = createSignal<{ text: string; filled: boolean } | null>(null)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  let servingsTouched = false
  let lastTried = untrack(() => {
    const initial = normalizeLink(props.initial.referenceUrl ?? '')
    return !props.importInitialLink && initial.ok ? initial.url : ''
  })
  let importTimer: ReturnType<typeof setTimeout> | undefined

  const link = createMemo(() => (url().trim() ? normalizeLink(url()) : null))
  const linkUrl = () => {
    const l = link()
    return l?.ok ? l.url : null
  }
  const linkError = () => {
    const l = link()
    return l && !l.ok ? l.error : null
  }

  const shownPhoto = () => {
    const p = photo()
    if (p.kind === 'new') return p.preview ?? null
    if (p.kind === 'remove' || !props.initial.ownPhotoKey) return null
    return photoUrl(props.initial.ownPhotoKey, 'thumb')
  }
  const photoEmpty = () => photo().kind === 'keep' && !props.initial.ownPhotoKey

  const replacePhoto = (next: PhotoState) => {
    const current = photo()
    if (current.preview) URL.revokeObjectURL(current.preview)
    setPhoto(next)
  }
  const setNewPhoto = (resized: ResizedPhoto) =>
    replacePhoto({ kind: 'new', photo: resized, preview: URL.createObjectURL(resized.thumb) })

  const pickPhoto = async (file: File) => {
    setPhotoBusy(true)
    setError(null)
    try {
      setNewPhoto(await resizePhoto(file))
    } catch {
      setError('この画像は読めませんでした')
    } finally {
      setPhotoBusy(false)
    }
  }

  const removePhoto = () => replacePhoto(props.initial.ownPhotoKey ? { kind: 'remove' } : { kind: 'keep' })

  const applyDraft = (draft: DishDraft) => {
    const fill = fillDraft(
      {
        referenceUrl: url(),
        name: name(),
        memo: memo(),
        tagCount: tagIds().length,
        ingredientCount: rows().length,
        servingsTouched,
        hasPhoto: !photoEmpty(),
      },
      draft,
    )
    const filled: string[] = []
    if (fill.referenceUrl) setUrl(fill.referenceUrl)
    if (fill.name) {
      setName(fill.name)
      filled.push('料理名')
    }
    if (fill.memo) {
      setMemo(fill.memo)
      filled.push('作り方')
    }
    if (fill.tagIds) {
      setTagIds(fill.tagIds)
      filled.push('品目')
    }
    if (fill.servings) {
      setServings(fill.servings)
      filled.push('何人分')
    }
    if (fill.ingredients) {
      setRows(fill.ingredients.map(ingredientToRow))
      filled.push('材料')
    }
    return { filled, imageUrl: fill.imageUrl }
  }

  const importFrom = async (raw: string) => {
    clearTimeout(importTimer)
    const l = normalizeLink(raw)
    if (!l.ok || l.url === lastTried) return
    const target = l.url
    lastTried = target
    setImporting(true)
    setImportNote(null)
    const draft = await importRecipe(target)
    if (lastTried !== target) return
    const { filled, imageUrl } = draft ? applyDraft(draft) : { filled: [], imageUrl: undefined }
    if (imageUrl) {
      const image = await importImage(imageUrl)
      const resized = image
        ? await resizePhoto(image, (width, height) => photoCrop(imageUrl, width, height)).catch(() => null)
        : null
      if (resized && lastTried === target && photoEmpty()) {
        setNewPhoto(resized)
        filled.push('写真')
      }
    }
    if (lastTried !== target) return
    setImporting(false)
    if (filled.length > 0) setImportNote({ text: `リンクから${filled.join('・')}を入れました`, filled: true })
    else if (!draft)
      setImportNote({ text: 'このリンクからは料理名や写真を読めませんでした。リンクだけでも登録できます', filled: false })
  }

  onSettled(() => {
    if (props.importInitialLink && url().trim()) void importFrom(url())
    return () => {
      clearTimeout(importTimer)
      const current = photo()
      if (current.preview) URL.revokeObjectURL(current.preview)
    }
  })

  const onUrlInput = (value: string) => {
    setUrl(value)
    clearTimeout(importTimer)
    importTimer = setTimeout(() => void importFrom(value), IMPORT_DELAY_MS)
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
    applyDraft({ ...EMPTY_DRAFT, referenceUrl: found.url, name: found.title })
    void importFrom(found.url)
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving() || photoBusy()) return
    const ingredients = rowsToIngredients(rows())
    if (!ingredients.ok) return setError(ingredients.error)
    setSaving(true)
    setError(null)
    const { preview: _preview, ...change } = photo()
    try {
      await props.onSubmit(
        {
          name: name(),
          referenceUrl: url(),
          servings: servings(),
          ingredients: ingredients.value,
          memo: memo(),
          tagIds: tagIds(),
        },
        change,
      )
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
          {props.pasteLabel ?? 'コピーしたリンクを貼る'}
        </button>
        <Show when={pasteNote()}>{(note) => <p class="text-xs text-amber-800">{note()}</p>}</Show>
        <input
          type="url"
          inputmode="url"
          aria-label="参考リンク"
          placeholder="https://"
          class={inputClass}
          value={url()}
          onInput={(e) => onUrlInput(e.currentTarget.value)}
        />
        <Show when={linkUrl()}>
          {(u) => (
            <div data-link-kind>
              <LinkBadge url={u()} />
            </div>
          )}
        </Show>
        <Show when={linkError()}>{(message) => <p class="text-xs text-red-600">{message()}</p>}</Show>
        <Show when={props.onOpenRegistered && !saving() && linkUrl()}>
          {(link) => (
            <Errored fallback={null}>
              <Loading fallback={null}>
                <RegisteredDishes link={link()} name={name()} onOpen={(id) => props.onOpenRegistered?.(id)} />
              </Loading>
            </Errored>
          )}
        </Show>
        <Show when={importing()}>
          <p class="text-xs text-stone-500" role="status">
            レシピを読んでいます…
          </p>
        </Show>
        <Show when={importNote()}>
          {(note) => (
            <p
              class={['text-xs font-medium', note().filled ? 'text-emerald-700' : 'text-stone-500']}
              role="status"
              data-imported
            >
              {note().text}
            </p>
          )}
        </Show>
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

      <div class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">写真(レシピの一場面のスクショなど)</span>
        <div class="flex items-center gap-3">
          <Show
            when={shownPhoto()}
            fallback={
              <span
                aria-hidden="true"
                class="flex size-20 shrink-0 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white text-xs text-stone-400"
              >
                写真なし
              </span>
            }
          >
            {(src) => (
              <img src={src()} alt="料理の写真" class="size-20 shrink-0 rounded-xl bg-stone-200 object-cover" data-dish-form-photo />
            )}
          </Show>
          <div class="flex flex-wrap items-center gap-x-1">
            <PhotoPicker
              label={photoBusy() ? '縮めています…' : shownPhoto() ? '写真を差し替える' : '写真を選ぶ'}
              disabled={photoBusy()}
              onPick={(file) => void pickPhoto(file)}
            />
            <Show when={shownPhoto() && !photoBusy()}>
              <button
                type="button"
                class="min-h-11 rounded-lg px-2 text-sm text-stone-500 active:bg-stone-100"
                onClick={removePhoto}
              >
                写真を外す
              </button>
            </Show>
          </div>
        </div>
      </div>

      <Boundary>
        <TagPicker kind="course" selected={tagIds()} onChange={setTagIds} label="品目(いくつでも)" />
      </Boundary>

      <div class="flex items-center justify-between gap-2">
        <span class="text-sm font-medium text-stone-600">何人分のレシピ</span>
        <ServingsStepper
          value={servings()}
          onChange={(value) => {
            servingsTouched = true
            setServings(value)
          }}
          label="何人分のレシピ"
        />
      </div>

      <div class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">材料({servings()}人分。あとからでもよい)</span>
        <IngredientEditor rows={rows()} onChange={setRows} />
      </div>

      <label class="flex flex-col gap-1">
        <span class="text-sm font-medium text-stone-600">作り方</span>
        <textarea rows={3} class={inputClass} value={memo()} onInput={(e) => setMemo(e.currentTarget.value)} />
      </label>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

      <button
        type="submit"
        disabled={saving() || photoBusy() || (!name().trim() && !url().trim())}
        class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
      >
        {saving() ? '保存中…' : props.submitLabel}
      </button>
    </form>
  )
}

function RegisteredDishes(props: { link: string; name: string; onOpen: (id: string) => void }) {
  const data = createMemo(() => getDishes({}))
  const found = createMemo(() => findRegistered(data().dishes, props.link, props.name))
  return (
    <For each={found()} keyed={(dish) => dish.id}>
      {(dish) => (
        <a
          href={`/dishes/${encodeURIComponent(dish().id)}`}
          class="text-xs font-medium text-amber-800 underline"
          data-registered
          onClick={(event) => {
            event.preventDefault()
            props.onOpen(dish().id)
          }}
        >
          もう登録してあります: {dishLabel(dish().name)}
        </a>
      )}
    </For>
  )
}
