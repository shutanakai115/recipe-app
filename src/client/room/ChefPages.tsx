import type { JSX } from '@solidjs/web'
import { For, Show, createSignal, flush, onSettled, untrack } from 'solid-js'
import { STAGE_NAME, TEMPER_NAME, formLine, formName, openingPage } from '~/lib/chef-page'
import { spriteOf } from '~/lib/chef-show'
import { daysAgoText, formatDay } from '~/lib/dates'
import { photoUrl } from '~/lib/photos'
import type { ChefPageView } from '~/worker/chef'
import { houseToday } from '../house-today'
import { call, client, errorMessage } from '../api'
import { Sheet } from '../components/Sheet'
import { IDLE_A, frameSrc } from './sprites'

export function ChefPagesSheet(props: { chefId: string | null; onClose: () => void }) {
  const [pages, setPages] = createSignal<ChefPageView[] | null>(null)
  const [error, setError] = createSignal<string | null>(null)
  const [at, setAt] = createSignal(0)
  let track: HTMLDivElement | undefined

  const turnTo = (index: number, behavior: ScrollBehavior) => track?.scrollTo({ left: index * track.clientWidth, behavior })

  onSettled(() => {
    call(client.api.chef.pages.$get()).then(
      (loaded) => {
        const start = openingPage(loaded, untrack(() => props.chefId))
        setPages(loaded)
        setAt(start)
        flush()
        turnTo(start, 'instant')
      },
      (e) => setError(errorMessage(e)),
    )
  })

  return (
    <Sheet title="うちの子" onClose={props.onClose}>
      <Show when={pages()} fallback={<p class="py-6 text-center text-sm font-bold text-ink/65">{error() ?? '読んでいます…'}</p>}>
        {(all) => (
          <>
            <Show when={all().length > 1}>
              <div class="mb-3 flex flex-wrap justify-center gap-1.5" data-chef-pills>
                <For each={all()}>
                  {(page, i) => (
                    <button
                      type="button"
                      aria-current={at() === i() ? 'true' : undefined}
                      class={[
                        'min-h-8 rounded-full border-2 px-3 text-xs font-black',
                        at() === i() ? 'border-ink bg-ink text-surface' : 'border-ink/40 text-ink/65',
                      ]}
                      onClick={() => turnTo(i(), 'smooth')}
                    >
                      {generationOf(page, i())}
                    </button>
                  )}
                </For>
              </div>
            </Show>
            <div
              ref={(el) => (track = el)}
              class="flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
              onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
              data-chef-pages
            >
              <For each={all()}>{(page) => <ChefPageCard page={page} />}</For>
            </div>
          </>
        )}
      </Show>
    </Sheet>
  )
}

const generationOf = (page: ChefPageView, index: number) =>
  index === 0 && page.leftOn === null ? `${page.generation}代目・いま` : `${page.generation}代目`

function ChefPageCard(props: { page: ChefPageView }) {
  const page = untrack(() => props.page)
  const here = page.leftOn === null
  const outcomes = `焦げ ${page.outcomes.burnt} ・ ふつう ${page.outcomes.plain} ・ 大成功 ${page.outcomes.great}`
  return (
    <section class="w-full shrink-0 snap-start snap-always" aria-label={page.name || 'シェフ'} data-chef-page={page.chefId}>
      <div class="flex items-end gap-3">
        <img src={frameSrc(spriteOf(page.form), IDLE_A)} alt="" draggable={false} class="h-28 w-auto max-w-[45%] object-contain" />
        <div class="min-w-0 pb-1">
          <p class="font-display text-2xl leading-tight">{page.name || '名前はまだない'}</p>
          <p class="text-sm font-black text-accent">
            {formName(page.form, page.favorite?.name)} ・ {STAGE_NAME[page.stage]}
          </p>
          <p class="mt-0.5 text-xs font-bold text-ink/65">{formLine(page.form)}</p>
        </div>
      </div>
      <dl class="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
        <Show
          when={here}
          fallback={<Row term="いっしょにいた">{`${formatDay(page.bornOn)}〜${formatDay(page.leftOn!)}`}</Row>}
        >
          <Row term="生まれた日">{`${formatDay(page.bornOn)}(${daysAgoText(page.bornOn, houseToday())})`}</Row>
        </Show>
        <Row term="料理した日">{`${page.cookDays}日`}</Row>
        <Show when={here && page.temper}>{(temper) => <Row term="気質">{TEMPER_NAME[temper()]}</Row>}</Show>
        <Row term={here ? 'よく作る料理' : 'いちばん作った'}>
          <Show when={page.favorite} fallback="まだ無い">
            {(dish) => (
              <span class="flex items-center gap-2">
                <Show when={dish().photoKey}>
                  {(key) => <img src={photoUrl(key(), 'thumb')} alt="" class="size-10 shrink-0 rounded-md border border-ink object-cover" />}
                </Show>
                <span>
                  {dish().name}({dish().times}回)
                </span>
              </span>
            )}
          </Show>
        </Row>
        <Row term="出来">{outcomes}</Row>
      </dl>
      <div class="mt-4 border-t-2 border-dashed border-ink/30 pt-3">
        <p class="mb-2 text-xs font-black text-ink/65">姿の歩み</p>
        <ol class="flex flex-wrap items-end gap-3">
          <For each={page.path}>
            {(step) => (
              <li class="flex flex-col items-center text-center">
                <img src={frameSrc(spriteOf(step.form), IDLE_A)} alt="" draggable={false} class="h-12 w-auto" />
                <span class="mt-1 text-xs font-bold">{STAGE_NAME[step.stage]}</span>
                <Show when={step.temper}>{(temper) => <span class="text-[0.65rem] text-ink/65">{TEMPER_NAME[temper()]}</span>}</Show>
              </li>
            )}
          </For>
        </ol>
      </div>
    </section>
  )
}

function Row(props: { term: string; children: JSX.Element }) {
  return (
    <>
      <dt class="font-bold text-ink/65">{props.term}</dt>
      <dd class="m-0 font-black tabular-nums">{props.children}</dd>
    </>
  )
}
