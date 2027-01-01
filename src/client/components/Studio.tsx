import type { JSX } from '@solidjs/web'
import { Errored, Loading, Show, createMemo } from 'solid-js'
import { dishLabel } from '~/lib/dishes'
import { getDishes, getTags, lastAnswer } from '../api'
import { MetChef } from '../room/MetChef'
import { IDLE_A, frameSrc } from '../room/sprites'
import { DishName, dishInitial } from './LinkBadge'
import { PhotoThumb } from './Photo'

export const CAPTION_TAB =
  'ml-2 rounded-t-md border-2 border-b-0 border-ink bg-highlight px-2.5 text-[10px] leading-4 font-black'
export const CAPTION_NAME =
  'line-clamp-2 max-w-full rounded-lg border-[2.5px] border-ink bg-surface px-3 py-0.5 font-display text-[17px] leading-snug break-words'

export function StudioScene(props: {
  dishId: string
  dishName: string
  referenceUrl: string | null
  photoKey: string | null
  onOpen: () => void
}) {
  return (
    <div class="tile-wall relative h-49 border-b-[2.5px] border-ink">
      <button
        type="button"
        class="absolute inset-0"
        aria-label={`${dishLabel(props.dishName)}のレシピを見る`}
        onClick={() => props.onOpen()}
        data-open-recipe
      />
      <HangingUtensils />
      <div class="wood-counter pointer-events-none absolute inset-x-0 bottom-0 h-8.5 border-t-[3px] border-ink" />
      <Show
        when={props.photoKey}
        fallback={<Chalkboard dishId={props.dishId} initial={dishInitial(props.dishName, props.referenceUrl)} />}
      >
        {(key) => (
          <div class="absolute top-10 right-14.5 left-6 h-32 overflow-hidden rounded-[10px] border-[2.5px] border-ink shadow-hard">
            <PhotoThumb photoKey={key()} alt={dishLabel(props.dishName)} class="size-full" />
          </div>
        )}
      </Show>
      <MetChef unmet={<ChefPlaceholder class="pointer-events-none absolute right-1.5 bottom-7 h-12 w-10" />}>
        {(sprite) => (
          <img
            src={frameSrc(sprite(), IDLE_A)}
            alt=""
            draggable={false}
            class="pointer-events-none absolute right-1 bottom-6 h-20 w-13 object-contain object-bottom"
            data-kitchen-chef={sprite()}
          />
        )}
      </MetChef>
      <div class="pointer-events-none absolute right-14 bottom-2 left-3 flex flex-col items-start">
        <span class={CAPTION_TAB}>本日の一品</span>
        <span class={CAPTION_NAME}>
          <DishName name={props.dishName} url={props.referenceUrl} />
        </span>
      </div>
    </div>
  )
}

function Chalkboard(props: { dishId: string; initial: string }) {
  return (
    <>
      <div class="pointer-events-none absolute top-11.5 right-19 left-10 flex h-28 flex-col items-center justify-center gap-1 rounded-lg border-[2.5px] border-ink bg-chalkboard px-2 text-center text-surface shadow-hard">
        <Errored fallback={<span class="font-display text-[22px]">{props.initial}</span>}>
          <Loading fallback={<span class="font-display text-[22px]">{props.initial}</span>}>
            <ChalkboardText dishId={props.dishId} initial={props.initial} />
          </Loading>
        </Errored>
        <span class="text-[10px] font-bold opacity-80">写真は作った日に撮れます</span>
      </div>
      <div class="pointer-events-none absolute top-37.5 left-7.5 h-6.5 w-3 border-2 border-ink bg-counter brightness-85" />
      <div class="pointer-events-none absolute top-37.5 right-21.5 h-6.5 w-3 border-2 border-ink bg-counter brightness-85" />
    </>
  )
}

function ChalkboardText(props: { dishId: string; initial: string }) {
  const dishes = createMemo(() => getDishes({}))
  const tags = createMemo(() => getTags(), lastAnswer(getTags))
  const dish = () => dishes().dishes.find((d) => d.id === props.dishId)
  const courses = () =>
    tags()
      .tags.filter((t) => dish()?.courseTagIds.includes(t.id))
      .map((t) => t.name)
  return (
    <>
      <Show when={dish()?.count === 0}>
        <span class="text-[10px] font-black tracking-widest opacity-80">はじめての一品</span>
      </Show>
      <span class="font-display text-[22px] leading-tight">
        {courses().length > 0 ? courses().join('・') : props.initial}
      </span>
    </>
  )
}

export function HangingUtensils() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 354 70"
      fill="none"
      stroke="currentColor"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      class="pointer-events-none absolute inset-x-0 top-0 h-15 w-full text-ink"
    >
      <line x1="14" y1="10" x2="340" y2="10" stroke-width="3.5" />
      <path d="M40 10 v6 M40 16 v26" />
      <path d="M30 42 q10 14 20 0z" class="fill-surface" />
      <path d="M78 10 v6 M78 16 v14" />
      <path d="M78 30 q-9 12 0 26 q9 -14 0 -26z M78 30 v26" class="fill-surface" />
      <path d="M290 10 v6" />
      <circle cx="290" cy="38" r="17" class="fill-ink" />
      <circle cx="290" cy="38" r="12" fill="#4a3a2e" stroke="none" />
      <path d="M290 16 v5" />
      <path d="M322 10 v6 M322 16 v22" />
      <path d="M316 38 h12 l-2 14 h-8z" class="fill-highlight" />
    </svg>
  )
}

export function ChefPlaceholder(props: { class?: JSX.ClassValue }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 80 96" class={['text-ink', props.class]} data-placeholder="chef">
      <path
        d="M18 40 C8 40 6 24 18 22 C18 10 32 6 38 14 C44 4 60 8 60 20 C72 20 74 38 62 40 Z"
        fill="#fff"
        stroke="currentColor"
        stroke-width="4"
      />
      <rect x="20" y="36" width="40" height="10" fill="#fff" stroke="currentColor" stroke-width="4" />
      <circle cx="40" cy="66" r="22" fill="#f6c79a" stroke="currentColor" stroke-width="4" />
      <path
        d="M26 58 q6 -5 11 0 M43 58 q6 -5 11 0"
        stroke="currentColor"
        stroke-width="4"
        fill="none"
        stroke-linecap="round"
      />
      <circle cx="32" cy="63" r="2.6" fill="currentColor" />
      <circle cx="48" cy="63" r="2.6" fill="currentColor" />
      <path
        d="M28 73 q6 -6 12 0 q6 -6 12 0 q-6 5 -12 1 q-6 4 -12 -1z"
        fill="#efebe3"
        stroke="currentColor"
        stroke-width="3"
        stroke-linejoin="round"
      />
      <circle cx="40" cy="83" r="5" class="fill-done" stroke="currentColor" stroke-width="3" />
    </svg>
  )
}
