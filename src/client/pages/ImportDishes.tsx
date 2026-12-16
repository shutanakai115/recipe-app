import { revalidate, useNavigate } from '@solidjs/router'
import type { JSX } from '@solidjs/web'
import { For, Show, createMemo, createSignal } from 'solid-js'
import { dishLabel } from '~/lib/dishes'
import { type MuseRow, musePrompt, readMuseCsv } from '~/lib/muse-csv'
import {
  IMPORT_CHUNK,
  type ImportItem,
  type ImportStatus,
  allChecked,
  chunk,
  groupByCourse,
  importRequest,
  isImportable,
  planImport,
  setChecks,
  startChecks,
  toImport,
} from '~/lib/muse-import'
import { client, errorMessage, getDishes, getTags, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { Icon } from '../components/Icon'
import { CopyButton } from '../components/Invite'
import { LinkBadge } from '../components/LinkBadge'

const inputClass =
  'w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

const STATUS_LABELS: Record<Exclude<ImportStatus['kind'], 'new'>, string> = {
  registered: '登録済み',
  repeat: '上と同じ料理',
}

export function ImportDishesPage() {
  const navigate = useNavigate()
  const [rows, setRows] = createSignal<MuseRow[] | null>(null)
  const [collection, setCollection] = createSignal('')
  const [answer, setAnswer] = createSignal('')
  return (
    <main class="px-4 pt-4">
      <Title text="まとめて取り込む" />
      <a href="/dishes" class="flex min-h-11 w-fit items-center gap-0.5 pr-3 text-sm text-stone-500">
        <Icon name="chevronLeft" class="size-4" />
        料理の一覧
      </a>
      <h1 class="mb-4 mt-1 text-xl font-bold">インスタの保存からまとめて取り込む</h1>
      <Show
        when={rows()}
        fallback={
          <AskMuse
            collection={collection()}
            onCollection={setCollection}
            answer={answer()}
            onAnswer={setAnswer}
            onRead={setRows}
          />
        }
      >
        {(read) => (
          <Boundary>
            <ImportList rows={read()} onBack={() => setRows(null)} onDone={() => navigate('/dishes')} />
          </Boundary>
        )}
      </Show>
    </main>
  )
}

function AskMuse(props: {
  collection: string
  onCollection: (text: string) => void
  answer: string
  onAnswer: (text: string) => void
  onRead: (rows: MuseRow[]) => void
}) {
  const [error, setError] = createSignal<string | null>(null)
  const [reading, setReading] = createSignal(false)
  const prompt = () => musePrompt(props.collection)

  const read = async (text: string) => {
    setReading(true)
    setError(null)
    try {
      const { tags } = await getTags()
      const result = readMuseCsv(
        text,
        tags.filter((t) => t.kind === 'course'),
      )
      if (result.ok) props.onRead(result.rows)
      else setError(result.error)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setReading(false)
    }
  }

  const pickFile = async (file: File) => {
    const text = await file.text().catch(() => null)
    if (text === null) return setError('このファイルは読めませんでした')
    props.onAnswer(text)
    await read(text)
  }

  return (
    <div class="flex flex-col gap-4">
      <ol class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-medium text-stone-500" aria-label="取り込みの流れ">
        <For each={FLOW}>
          {(step, i) => (
            <li class="flex items-center gap-1.5">
              <Show when={i() > 0}>
                <Icon name="chevronRight" class="size-3 text-stone-400" />
              </Show>
              {step}
            </li>
          )}
        </For>
      </ol>

      <Step number={1} title="Muse に CSV を作ってもらう">
        <p class="text-sm text-stone-600">
          Meta の AI の Muse に、インスタで保存したリールの料理を CSV にしてもらいます。先に Muse とインスタをつないでおいてください。
        </p>
        <label class="flex flex-col gap-1">
          <span class="text-sm font-medium text-stone-600">保存したコレクションの名前(なければ空のまま)</span>
          <input
            class={inputClass}
            placeholder="例: レシピ"
            value={props.collection}
            onInput={(e) => props.onCollection(e.currentTarget.value)}
          />
        </label>
        <PromptPreview text={prompt()} />
        <CopyButton text={prompt()} label="頼む文をコピー" class="w-full" accent />
        <p class="text-sm text-stone-600">Muse のアプリか、インスタの DM の Muse に貼って送ってください。</p>
      </Step>

      <Step number={2} title="Muse の答えを入れる">
        <label class="flex min-h-12 items-center justify-center rounded-xl border border-stone-300 bg-white font-semibold text-stone-700 active:bg-stone-100">
          CSV のファイルを選ぶ
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            class="sr-only"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (file) void pickFile(file)
            }}
          />
        </label>
        <p class="text-center text-sm text-stone-500">または、答えをそのまま貼る</p>
        <textarea
          rows={5}
          aria-label="Muse の答え"
          placeholder="Muse の答えを、そのまま全部貼ってください"
          class={inputClass}
          value={props.answer}
          onInput={(e) => props.onAnswer(e.currentTarget.value)}
        />

        <Show when={error()}>
          {(message) => (
            <p class="text-sm text-red-600" role="alert">
              {message()}
            </p>
          )}
        </Show>
        <button
          type="button"
          disabled={reading() || !props.answer.trim()}
          class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          onClick={() => void read(props.answer)}
        >
          {reading() ? '読んでいます…' : '読む'}
        </button>
      </Step>
    </div>
  )
}

const FLOW = ['Muse で CSV を作る', '答えを入れる', '選んで取り込む']

function Step(props: { number: number; title: string; children: JSX.Element }) {
  return (
    <section class="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4" aria-label={props.title}>
      <h2 class="flex items-center gap-2 font-bold">
        <span class="flex size-7 shrink-0 items-center justify-center rounded-full bg-pink-600 text-sm text-white">{props.number}</span>
        {props.title}
      </h2>
      {props.children}
    </section>
  )
}

function PromptPreview(props: { text: string }) {
  const [open, setOpen] = createSignal(false)
  return (
    <div class="rounded-xl bg-stone-50 px-3 py-2.5">
      <p aria-label="Muse に頼む文" class={['whitespace-pre-wrap text-sm text-stone-600', !open() && 'line-clamp-2']}>
        {props.text}
      </p>
      <button
        type="button"
        class="mt-1 flex min-h-9 items-center gap-0.5 text-sm font-medium text-pink-700"
        aria-expanded={open() ? "true" : "false"}
        onClick={() => void setOpen(!open())}
      >
        {open() ? 'たたむ' : '全文を見る'}
        <Icon name="chevronDown" class={open() ? 'size-4 rotate-180' : 'size-4'} />
      </button>
    </div>
  )
}

function ImportList(props: { rows: MuseRow[]; onBack: () => void; onDone: () => void }) {
  const dishes = createMemo(() => getDishes({}))
  const tags = createMemo(() => getTags())
  const courses = () => tags().tags.filter((t) => t.kind === 'course')
  const items = createMemo(() => planImport(props.rows, dishes().dishes))
  const groups = createMemo(() => groupByCourse(items(), courses().map((t) => t.id)))
  const [picked, setPicked] = createSignal<Set<number> | null>(null)
  const checked = () => picked() ?? startChecks(items())
  const chosen = () => toImport(items(), checked())
  const [progress, setProgress] = createSignal<number | null>(null)
  const [failure, setFailure] = createSignal<string | null>(null)

  const courseName = (tagId: string | null) => courses().find((t) => t.id === tagId)?.name ?? '品目なし'

  const toggle = (item: ImportItem, on: boolean) => setPicked(setChecks([item], checked(), on))

  const run = async () => {
    const requests = chosen().map(importRequest)
    let done = 0
    setFailure(null)
    setProgress(0)
    try {
      for (const part of chunk(requests, IMPORT_CHUNK)) {
        await send(() => client.api.dishes.import.$post({ json: { dishes: part } }), { revalidate: false })
        done += part.length
        setProgress(done)
      }
      revalidate()
      props.onDone()
    } catch (e) {
      setFailure(
        `${done}件を取り込みました。残りの${requests.length - done}件は取り込めませんでした(${errorMessage(e)})。もう一度押すと、続きから取り込みます`,
      )
      revalidate()
    } finally {
      setProgress(null)
    }
  }

  return (
    <div class="flex flex-col gap-3">
      <div class="flex items-center justify-between gap-2">
        <button
          type="button"
          class="-ml-2 flex min-h-11 items-center gap-0.5 rounded-lg px-2 text-sm text-stone-600 active:bg-stone-100"
          onClick={() => props.onBack()}
        >
          <Icon name="chevronLeft" class="size-4" />
          貼り直す
        </button>
        <p class="text-sm text-stone-600" data-import-count>
          {items().length}件中 {chosen().length}件に印
        </p>
      </div>

      <For each={groups()} keyed={(group) => group.tagId ?? ''}>
        {(group) => (
          <section class="flex flex-col" aria-label={courseName(group().tagId)}>
            <div class="flex items-center justify-between gap-2 border-b border-stone-200 pb-1">
              <h2 class="font-bold">
                {courseName(group().tagId)}
                <span class="ml-1 text-sm font-normal text-stone-500">{group().items.length}件</span>
              </h2>
              <Show when={group().items.some(isImportable)}>
                <button
                  type="button"
                  class="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-600 active:bg-brand-50"
                  onClick={() => setPicked(setChecks(group().items, checked(), !allChecked(group().items, checked())))}
                >
                  {allChecked(group().items, checked()) ? '全部外す' : '全部付ける'}
                </button>
              </Show>
            </div>
            <ul class="flex flex-col divide-y divide-stone-100">
              <For each={group().items} keyed={(item) => item.at}>
                {(item) => <ImportRow item={item()} checked={checked().has(item().at)} onToggle={(on) => toggle(item(), on)} />}
              </For>
            </ul>
          </section>
        )}
      </For>

      <div class="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] -mx-4 flex flex-col gap-2 bg-white/95 px-4 py-3">
        <Show when={failure()}>
          {(message) => (
            <p class="text-sm text-red-600" role="alert">
              {message()}
            </p>
          )}
        </Show>
        <button
          type="button"
          disabled={progress() !== null || chosen().length === 0}
          class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          onClick={() => void run()}
        >
          {progress() === null ? `${chosen().length}件を取り込む` : `取り込んでいます… ${progress()}/${chosen().length}件`}
        </button>
      </div>
    </div>
  )
}

function ImportRow(props: { item: ImportItem; checked: boolean; onToggle: (on: boolean) => void }) {
  const status = () => props.item.status
  const csvName = () => dishLabel(props.item.draft.name ?? '')
  const name = () => {
    const s = status()
    return s.kind === 'new' ? dishLabel(s.name) : csvName()
  }
  const label = () => {
    const s = status()
    return s.kind === 'new' ? null : STATUS_LABELS[s.kind]
  }
  return (
    <li>
      <label class={['flex items-start gap-3 py-2', label() && 'text-stone-400']}>
        <input
          type="checkbox"
          aria-label={name()}
          class="mt-0.5 size-5 shrink-0 accent-brand-600"
          checked={props.checked && !label()}
          disabled={!!label()}
          onChange={(e) => props.onToggle(e.currentTarget.checked)}
        />
        <span class="min-w-0 flex-1">
          <span class="block break-words font-medium">{name()}</span>
          <Show when={name() !== csvName()}>
            <span class="block text-xs text-stone-500">同じ名前の料理があるので、名前に付け足します</span>
          </Show>
          <span class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-stone-500">
            <Show when={props.item.draft.referenceUrl}>{(url) => <LinkBadge url={url()} />}</Show>
            <span>材料 {props.item.draft.ingredients.length}</span>
          </span>
        </span>
        <Show when={label()}>
          {(text) => <span class="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-500">{text()}</span>}
        </Show>
      </label>
    </li>
  )
}
