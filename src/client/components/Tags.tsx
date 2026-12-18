import { For, Show, createMemo, createSignal } from 'solid-js'
import { MEAL_SLOTS, MEAL_SLOT_NAMES, type MealSlot } from '~/lib/meal-slots'
import { pickRating } from '~/lib/reactions'
import { TAG_KIND_LABELS, TAG_NAME_MAX, type Tag, type TagKind } from '~/lib/tags'
import { client, errorMessage, getTags, send } from '../api'
import { Icon, type IconName } from './Icon'

type Tone = { on: string; off: string; still: string }

const kindIcon: Record<TagKind, IconName> = { course: 'utensils', rating: 'heart', memo: 'pencil' }
const tone: Record<TagKind, Tone> = {
  rating: {
    on: 'border-amber-500 bg-amber-50 font-semibold text-amber-800',
    off: 'border-amber-200 bg-white text-stone-600',
    still: 'bg-amber-50 text-amber-800',
  },
  memo: {
    on: 'border-sky-600 bg-sky-50 font-semibold text-sky-800',
    off: 'border-sky-200 bg-white text-stone-600',
    still: 'bg-sky-50 text-sky-800',
  },
  course: {
    on: 'border-emerald-600 bg-emerald-50 font-semibold text-emerald-800',
    off: 'border-emerald-200 bg-white text-stone-600',
    still: 'bg-emerald-50 text-emerald-800',
  },
}
const mealTone: Tone = {
  on: 'border-stone-600 bg-stone-100 font-semibold text-stone-800',
  off: 'border-stone-300 bg-white text-stone-600',
  still: 'bg-stone-100 text-stone-700',
}

export function TagChip(props: { tag: Pick<Tag, 'kind' | 'name'>; count?: number }) {
  return (
    <span
      class={['inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs', tone[props.tag.kind].still]}
      data-tag-kind={props.tag.kind}
    >
      <Icon name={kindIcon[props.tag.kind]} class="size-3" />
      {props.tag.name}
      <Show when={props.count !== undefined && props.count > 1}>
        <span class="tabular-nums">{props.count}</span>
      </Show>
    </span>
  )
}

export function CookCount(props: { count: number; class?: string }) {
  return (
    <Show when={props.count > 0} fallback={<span class="text-stone-300">–</span>}>
      <span
        class={['inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums text-stone-600', props.class]}
        aria-label={`作った回数 ${props.count}回`}
        data-cook-count={props.count}
      >
        <Icon name="utensils" class="size-4" />
        {props.count}
      </span>
    </Show>
  )
}

function ChipButton(props: {
  name: string
  icon: IconName
  tone: Tone
  kind: string
  selected: boolean
  onClick: () => void
  label?: string
}) {
  return (
    <button
      type="button"
      aria-pressed={props.selected ? 'true' : 'false'}
      aria-label={props.label}
      data-tag-kind={props.kind}
      class={[
        'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm',
        props.selected ? props.tone.on : props.tone.off,
      ]}
      onClick={() => props.onClick()}
    >
      <Icon name={props.selected ? 'check' : props.icon} class="size-4" />
      {props.name}
    </button>
  )
}

export function TagButton(props: {
  tag: Pick<Tag, 'kind' | 'name'>
  selected: boolean
  onClick: () => void
  label?: string
}) {
  return (
    <ChipButton
      name={props.tag.name}
      icon={kindIcon[props.tag.kind]}
      tone={tone[props.tag.kind]}
      kind={props.tag.kind}
      selected={props.selected}
      onClick={props.onClick}
      label={props.label}
    />
  )
}

export function MealPicker(props: { selected: MealSlot; onChange: (meal: MealSlot) => void }) {
  return (
    <fieldset class="flex flex-col gap-1.5">
      <legend class="mb-1 text-sm font-medium text-stone-600">時間</legend>
      <div class="flex flex-wrap gap-2">
        <For each={MEAL_SLOTS}>
          {(meal) => (
            <ChipButton
              name={MEAL_SLOT_NAMES[meal]}
              icon="clock"
              tone={mealTone}
              kind="meal"
              selected={props.selected === meal}
              onClick={() => props.onChange(meal)}
            />
          )}
        </For>
      </div>
    </fieldset>
  )
}

export function RatingPicker(props: { selected: string | null; onChange: (id: string | null) => void; label: string }) {
  const tags = createMemo(() => getTags())
  return (
    <fieldset class="flex flex-col gap-1.5">
      <legend class="mb-1 text-sm font-medium text-stone-600">{props.label}</legend>
      <div class="flex flex-wrap gap-2">
        <For keyed={(t) => t.id} each={tags().tags.filter((t) => t.kind === 'rating')}>
          {(tag) => (
            <TagButton
              tag={tag()}
              selected={props.selected === tag().id}
              onClick={() => props.onChange(pickRating(props.selected, tag().id))}
            />
          )}
        </For>
      </div>
    </fieldset>
  )
}

export function TagPicker(props: {
  kind: Exclude<TagKind, 'rating'>
  selected: string[]
  onChange: (ids: string[]) => void
  label: string
}) {
  const tags = createMemo(() => getTags())
  const ofKind = () => tags().tags.filter((t) => t.kind === props.kind)
  const [adding, setAdding] = createSignal(false)
  const [name, setName] = createSignal('')
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const toggle = (id: string) => {
    const on = props.selected.includes(id)
    props.onChange(on ? props.selected.filter((x) => x !== id) : [...props.selected, id])
  }

  const add = async (event: SubmitEvent) => {
    event.preventDefault()
    if (busy() || !name().trim()) return
    setBusy(true)
    setError(null)
    try {
      const { tag } = await send(() => client.api.tags.$post({ json: { kind: props.kind, name: name() } }))
      props.onChange([...new Set([...props.selected, tag.id])])
      setName('')
      setAdding(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <fieldset class="flex flex-col gap-1.5">
      <legend class="mb-1 text-sm font-medium text-stone-600">{props.label}</legend>
      <div class="flex flex-wrap gap-2">
        <For keyed={(t) => t.id} each={ofKind()}>
          {(tag) => <TagButton tag={tag()} selected={props.selected.includes(tag().id)} onClick={() => toggle(tag().id)} />}
        </For>
        <Show when={!adding()}>
          <button
            type="button"
            class="flex min-h-11 items-center gap-1 rounded-full border border-dashed border-stone-300 px-3 text-sm text-stone-500 active:bg-stone-100"
            onClick={() => setAdding(true)}
          >
            <Icon name="plus" class="size-4" />
            {TAG_KIND_LABELS[props.kind]}のタグを足す
          </button>
        </Show>
      </div>
      <Show when={adding()}>
        <form class="flex gap-2" onSubmit={add}>
          <input
            ref={(el) => queueMicrotask(() => el.focus())}
            aria-label={`足す${TAG_KIND_LABELS[props.kind]}のタグ`}
            placeholder="タグの名前"
            maxlength={TAG_NAME_MAX}
            enterkeyhint="done"
            class="w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500"
            value={name()}
            onInput={(e) => setName(e.currentTarget.value)}
          />
          <button
            type="submit"
            disabled={busy() || !name().trim()}
            class="min-h-11 shrink-0 rounded-xl bg-brand-600 px-4 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          >
            足す
          </button>
          <button
            type="button"
            class="min-h-11 shrink-0 rounded-lg px-2 text-sm text-stone-500 active:bg-stone-100"
            onClick={() => {
              setAdding(false)
              setName('')
              setError(null)
            }}
          >
            やめる
          </button>
        </form>
        <p class="text-xs text-stone-500">足したタグは名前を直せません。消すのは設定からです</p>
      </Show>
      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>
    </fieldset>
  )
}
