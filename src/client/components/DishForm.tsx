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
import { Button } from './Button'
import { IngredientEditor } from './IngredientEditor'
import { LinkBadge } from './LinkBadge'
import { ERROR, FIELD, HINT, LABEL, NOTE } from './looks'
import { PhotoPicker } from './Photo'
import { ServingsStepper } from './Sheet'
import { TagPicker } from './Tags'

export type PhotoChange = FormPhotoChange<ResizedPhoto>

type PhotoState = PhotoChange & { preview?: string }

const newPhotoState = (photo: ResizedPhoto): PhotoState => ({
  kind: 'new',
  photo,
  preview: URL.createObjectURL(photo.thumb),
})

const IMPORT_DELAY_MS = 600

export function DishForm(props: {
  initial: FormFields
  ownPhotoKey?: string | null
  initialPhoto?: ResizedPhoto | null
  submitLabel: string
  importInitialLink?: boolean
  pasteLabel?: string
  onOpenRegistered?: (dish: { id: string; name: string }) => void
  registeredLabel?: string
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
    untrack(() => (props.initialPhoto ? newPhotoState(props.initialPhoto) : { kind: 'keep' })),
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
  const setNewPhoto = (resized: ResizedPhoto) => replacePhoto(newPhotoState(resized))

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
    (snapshot) => {
      props.onChange?.(snapshot)
    },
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
        photoChange(),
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
        <div class={[NOTE, 'flex items-center justify-between gap-2 py-1 pr-1 pl-3']}>
          <span>前の続きです</span>
          <button
            type="button"
            class="min-h-11 rounded-full px-3 font-black active:bg-ink/10"
            onClick={() => props.onClear?.()}
          >
            クリア
          </button>
        </div>
      </Show>

      <div class="flex flex-col gap-1">
        <span class={LABEL}>参考リンク</span>
        <Button variant="accent" size="lg" class="mb-1" onClick={() => void pasteLink()}>
          {props.pasteLabel ?? 'コピーしたリンクを貼る'}
        </Button>
        <Show when={pasteNote()}>{(note) => <p class={[HINT, 'text-ink']}>{note()}</p>}</Show>
        <input
          type="url"
          inputmode="url"
          aria-label="参考リンク"
          placeholder="https://"
          class={FIELD}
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
        <Show when={linkError()}>{(message) => <p class={[ERROR, 'text-xs']}>{message()}</p>}</Show>
        <Show when={props.onOpenRegistered && !saving() && linkUrl()}>
          {(link) => (
            <Errored fallback={null}>
              <Loading fallback={null}>
                <RegisteredDishes
                  link={link()}
                  name={name()}
                  label={props.registeredLabel}
                  onOpen={(dish) => props.onOpenRegistered?.(dish)}
                />
              </Loading>
            </Errored>
          )}
        </Show>
        <Show when={importing()}>
          <p class={HINT} role="status">
            レシピを読んでいます…
          </p>
        </Show>
        <Show when={importNote()}>
          {(note) => (
            <p
              class={['text-xs font-black', note().filled ? 'text-done' : 'text-ink/60']}
              role="status"
              data-imported
            >
              {note().text}
            </p>
          )}
        </Show>
      </div>

      <label class="flex flex-col gap-1">
        <span class={LABEL}>料理名(リンクがあれば、あとでもよい)</span>
        <input
          maxlength={100}
          placeholder="例: 回鍋肉"
          class={FIELD}
          value={name()}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </label>

      <div class="flex flex-col gap-1">
        <span class={LABEL}>写真(レシピの一場面のスクショなど)</span>
        <div class="flex items-center gap-3">
          <Show
            when={shownPhoto()}
            fallback={
              <span
                aria-hidden="true"
                class="flex size-20 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-ink/45 bg-wall text-xs font-bold text-ink/50"
              >
                写真なし
              </span>
            }
          >
            {(src) => (
              <img src={src()} alt="料理の写真" class="size-20 shrink-0 rounded-xl border-2 border-ink bg-wall object-cover" data-dish-form-photo />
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
                class="min-h-11 rounded-full px-2 text-sm font-black text-accent active:bg-accent/10"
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
        <span class={LABEL}>何人分のレシピ</span>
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
        <span class={LABEL}>材料({servings()}人分。あとからでもよい)</span>
        <IngredientEditor rows={rows()} onChange={setRows} />
      </div>

      <label class="flex flex-col gap-1">
        <span class={LABEL}>作り方</span>
        <textarea rows={3} class={FIELD} value={memo()} onInput={(e) => setMemo(e.currentTarget.value)} />
      </label>

      <Show when={error()}>{(message) => <p class={ERROR}>{message()}</p>}</Show>

      <Button type="submit" variant="primary" size="lg" disabled={saving() || photoBusy() || (!name().trim() && !url().trim())}>
        {saving() ? '保存中…' : props.submitLabel}
      </Button>
    </form>
  )
}

function RegisteredDishes(props: {
  link: string
  name: string
  label: string | undefined
  onOpen: (dish: { id: string; name: string }) => void
}) {
  const data = createMemo(() => getDishes({}))
  const found = createMemo(() => findRegistered(data().dishes, props.link, props.name))
  return (
    <For each={found()} keyed={(dish) => dish.id}>
      {(dish) => (
        <a
          href={`/dishes/${encodeURIComponent(dish().id)}`}
          class="text-xs font-black text-accent underline"
          data-registered
          onClick={(event) => {
            event.preventDefault()
            props.onOpen({ id: dish().id, name: dish().name })
          }}
        >
          もう登録してあります: {dishLabel(dish().name)}
          {props.label}
        </a>
      )}
    </For>
  )
}
