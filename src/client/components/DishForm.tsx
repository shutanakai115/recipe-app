import { Errored, For, Loading, Show, createEffect, createMemo, createSignal, onSettled, untrack } from 'solid-js'
import { type DishDraft, type DraftState, EMPTY_DRAFT, fillDraft, findRegistered, photoCrop } from '~/lib/dish-draft'
import { type DishRequest, dishLabel } from '~/lib/dishes'
import type { FormFields, FormSnapshot, PhotoChange as FormPhotoChange } from '~/lib/form-draft'
import { type ImportNote, importNote as noteFor } from '~/lib/import-note'
import { type IngredientRow, ingredientToRow, rowsToIngredients } from '~/lib/ingredients'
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

export type PhotoChange = FormPhotoChange<ResizedPhoto>

type PhotoState = PhotoChange & { preview?: string }

const IMPORT_DELAY_MS = 600

export function DishForm(props: {
  initial: FormFields
  ownPhotoKey?: string | null
  initialPhoto?: ResizedPhoto | null
  submitLabel: string
  importInitialLink?: boolean
  pasteLabel?: string
  onOpenRegistered?: (id: string) => void
  onSubmit: (dish: DishRequest, photo: PhotoChange) => Promise<unknown>
  onChange?: (snapshot: FormSnapshot<ResizedPhoto>) => void
  onClear?: () => void
}) {
  const [url, setUrl] = createSignal(() => props.initial.referenceUrl)
  const [name, setName] = createSignal(() => props.initial.name)
  const [servings, setServings] = createSignal(() => props.initial.servings)
  const [servingsTouched, setServingsTouched] = createSignal(() => props.initial.servingsTouched)
  const [rows, setRows] = createSignal<IngredientRow[]>(() => props.initial.rows)
  const [memo, setMemo] = createSignal(() => props.initial.memo)
  const [tagIds, setTagIds] = createSignal<string[]>(() => props.initial.tagIds)
  const [photo, setPhoto] = createSignal<PhotoState>(
    untrack((): PhotoState => {
      const restored = props.initialPhoto
      return restored ? { kind: 'new', photo: restored, preview: URL.createObjectURL(restored.thumb) } : { kind: 'keep' }
    }),
  )
  const [photoBusy, setPhotoBusy] = createSignal(false)
  const [pasteNote, setPasteNote] = createSignal<string | null>(null)
  const [importing, setImporting] = createSignal(false)
  const [importNote, setImportNote] = createSignal<ImportNote | null>(null)
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  let lastTried = untrack(() => {
    const initial = normalizeLink(props.initial.referenceUrl)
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
    if (p.kind === 'remove' || !props.ownPhotoKey) return null
    return photoUrl(props.ownPhotoKey, 'thumb')
  }
  const photoEmpty = () => photo().kind === 'keep' && !props.ownPhotoKey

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

  const removePhoto = () => replacePhoto(props.ownPhotoKey ? { kind: 'remove' } : { kind: 'keep' })

  const photoChange = (): PhotoChange => {
    const { preview: _preview, ...change } = photo()
    return change
  }

  createEffect(
    (): FormSnapshot<ResizedPhoto> => ({
      referenceUrl: url(),
      name: name(),
      tagIds: tagIds(),
      servings: servings(),
      servingsTouched: servingsTouched(),
      rows: rows(),
      memo: memo(),
      photo: photoChange(),
    }),
    (snapshot) => props.onChange?.(snapshot),
  )

  const formState = (): DraftState => ({
    referenceUrl: url(),
    name: name(),
    memo: memo(),
    tagCount: tagIds().length,
    ingredientCount: rows().length,
    servingsTouched: servingsTouched(),
    hasPhoto: !photoEmpty(),
  })

  const applyDraft = (draft: DishDraft, before: DraftState) => {
    const fill = fillDraft(before, draft)
    if (fill.referenceUrl) setUrl(fill.referenceUrl)
    if (fill.name) setName(fill.name)
    if (fill.memo) setMemo(fill.memo)
    if (fill.tagIds) setTagIds(fill.tagIds)
    if (fill.servings) setServings(fill.servings)
    if (fill.ingredients) setRows(fill.ingredients.map(ingredientToRow))
    return fill.imageUrl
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
    const before = formState()
    const imageUrl = draft ? applyDraft(draft, before) : undefined
    let photoFetched = false
    if (imageUrl) {
      const image = await importImage(imageUrl)
      const resized = image
        ? await resizePhoto(image, (width, height) => photoCrop(imageUrl, width, height)).catch(() => null)
        : null
      if (resized && lastTried === target && photoEmpty()) {
        setNewPhoto(resized)
        photoFetched = true
      }
    }
    if (lastTried !== target) return
    setImporting(false)
    setImportNote(noteFor(draft, before, photoFetched))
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
    applyDraft({ ...EMPTY_DRAFT, referenceUrl: found.url, name: found.title }, formState())
    void importFrom(found.url)
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving() || photoBusy()) return
    const ingredients = rowsToIngredients(rows())
    if (!ingredients.ok) return setError(ingredients.error)
    setSaving(true)
    setError(null)
    const change = photoChange()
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
      <Show when={props.onClear}>
        <div class="flex items-center justify-between gap-2 rounded-xl bg-brand-50 py-1 pl-3 pr-1 text-sm text-brand-700">
          <span class="font-medium">前の続きです</span>
          <button
            type="button"
            class="min-h-11 rounded-lg px-3 font-semibold active:bg-brand-100"
            onClick={() => props.onClear?.()}
          >
            クリア
          </button>
        </div>
      </Show>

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
            setServingsTouched(true)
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
