import { Show, createSignal, onSettled } from 'solid-js'
import type { Outcome } from '~/lib/chef'
import { type Point, canStand } from '~/lib/chef-floor'
import { type Beat, type Reaction, type Sprite, cookShow, reactionOf } from '~/lib/chef-show'
import { reducedMotion } from '../motion'
import { type PlacedFloorObject, type RoomLayout, counterSpots } from './scene'
import {
  ASPECT,
  COOK_A,
  COOK_B,
  EAT,
  HEIGHT,
  IDLE_A,
  IDLE_B,
  MEAL_W,
  POP,
  type Prop,
  WALK_A,
  WALK_B,
  WIND,
  frameSrc,
  preload,
  propBox,
  propSrc,
} from './sprites'

export type ChefShow = { outcome: Outcome; sprite: Sprite; dish: string | null }
export type ChefCue = { show: ChefShow; skipped: () => boolean; done: () => void }
export type Resident = { sprite: Sprite; name: string; atCounter: boolean }

const GLIDES: ReadonlySet<Sprite> = new Set(['watcher'])

const OUTCOME_TEXT: Record<Outcome, { head: string; sub: string | null }> = {
  burnt: { head: 'ちょっと焦げた', sub: 'でも、ぜんぶ食べた' },
  plain: { head: 'ふつうにできた', sub: null },
  great: { head: '大成功!', sub: 'ほっぺが落ちそう' },
}

const REACT_MS = { wind: 260, total: 1100 }
const TAG_MS = 4000
const CARD_LIFT_MAX = 190

type Doing =
  | { kind: 'idle'; until: number }
  | { kind: 'walk'; to: Point }
  | { kind: 'react'; reaction: Reaction; at: number }
  | { kind: 'show'; cue: ChefCue; beats: Beat[]; at: number; from: Point; beat: Beat | null }

type Floor = { spot: () => Point; counter: Point; counterTop: Point }

function floorOf(room: RoomLayout): Floor {
  const u = room.unit
  const feet = (o: PlacedFloorObject) => o.y + o.h
  const back = room.floor.filter((o) => o.object.row === 'back')
  const top = Math.max(...back.map(feet)) + 24 * u
  const bottom = room.area.h - 24 * u
  const left = Math.min(...room.floor.map((o) => o.x)) + 24 * u
  const right = Math.max(...room.floor.map((o) => o.x + o.w)) - 24 * u
  return {
    ...counterSpots(room),
    spot: () => {
      for (let i = 0; i < 60; i++) {
        const p = { x: left + Math.random() * (right - left), y: top + Math.random() * (bottom - top) }
        if (canStand(p, room.floor, u)) return p
      }
      return { x: (left + right) / 2, y: top }
    },
  }
}

const beatAt = (beats: Beat[], elapsed: number) => {
  let start = 0
  for (const beat of beats) {
    if (elapsed < start + beat.ms) return { beat, u: (elapsed - start) / beat.ms }
    start += beat.ms
  }
  return null
}

export function ChefActor(props: {
  room: RoomLayout
  cue: ChefCue | null
  resident: Resident | null
  resting: boolean
  onOpen: () => void
}) {
  const room = props.room
  const u = room.unit
  const floor = floorOf(room)
  const [sprite, setSprite] = createSignal<Sprite | null>(null)
  const [card, setCard] = createSignal<{ dish?: string | null; head: string; sub: string | null; outcome: Outcome } | null>(null)
  const [bubble, setBubble] = createSignal<string | null>(null)
  const [prop, setProp] = createSignal<Prop | null>(null)
  const [tag, setTag] = createSignal<{ x: number; y: number; until: number } | null>(null)
  let shown: Sprite | null = null
  let el: HTMLButtonElement | undefined
  let img: HTMLImageElement | undefined
  const pose = { ...floor.spot(), dir: 1, lift: 0 }
  let doing: Doing = { kind: 'idle', until: 0 }
  let played: ChefCue | null = null
  let living: Resident | null = null
  const started = performance.now()

  const show = (next: Sprite) => {
    shown = next
    setSprite(next)
    preload(next)
  }

  const setFrame = (frame: number) => {
    if (!img || !shown) return
    const src = frameSrc(shown, frame)
    if (img.getAttribute('src') === src) return
    img.setAttribute('src', src)
    const w = frame >= COOK_A ? MEAL_W[shown] : 1
    img.style.left = `${(1 - w) * 50}%`
    img.style.width = `${w * 100}%`
  }

  const place = () => {
    if (!el || !shown) return
    const h = HEIGHT[shown] * u
    const w = h * ASPECT[shown]
    Object.assign(el.style, {
      left: `${pose.x - w / 2}px`,
      top: `${pose.y - h - pose.lift}px`,
      width: `${w}px`,
      height: `${h}px`,
      zIndex: String(Math.round(pose.y)),
    })
    if (img) img.style.transform = `scaleX(${pose.dir})`
  }

  const rest = (now: number) => {
    doing = reducedMotion() || Math.random() < 0.5 ? { kind: 'idle', until: now + 2500 + Math.random() * 3000 } : { kind: 'walk', to: floor.spot() }
  }

  const step = (now: number, dt: number) => {
    const t = now - started
    pose.lift = 0
    if (doing.kind === 'show') return playShow(now, doing)
    if (doing.kind === 'react') {
      const since = now - doing.at
      if (since >= REACT_MS.total) {
        setBubble(null)
        setTag({ x: pose.x, y: pose.y, until: now + TAG_MS })
        doing = { kind: 'idle', until: now + TAG_MS }
        return
      }
      const popped = since >= REACT_MS.wind
      if (popped && doing.reaction === 'hop') pose.lift = Math.sin(((since - REACT_MS.wind) / (REACT_MS.total - REACT_MS.wind)) * Math.PI) * 14 * u
      return setFrame(popped ? POP : WIND)
    }
    if (doing.kind === 'walk') {
      const glide = GLIDES.has(shown!)
      const dx = doing.to.x - pose.x
      const dy = doing.to.y - pose.y
      const d = Math.hypot(dx, dy)
      const v = (glide ? 0.022 : 0.04) * dt * u
      if (d < v) {
        pose.x = doing.to.x
        pose.y = doing.to.y
        rest(now)
      } else {
        pose.x += (dx / d) * v
        pose.y += (dy / d) * v
        if (Math.abs(dx) > 2) pose.dir = dx > 0 ? 1 : -1
      }
      const phase = Math.floor(t / (glide ? 420 : 200)) % 2
      if (!glide && phase === 0) pose.lift = 2 * u
      return setFrame(phase ? WALK_B : WALK_A)
    }
    setFrame(t % 2400 < 1600 ? IDLE_A : IDLE_B)
    if (now > doing.until) rest(now)
  }

  const endShow = ({ done }: ChefCue) => {
    setCard(null)
    setBubble(null)
    setProp(null)
    pose.x = floor.counter.x
    pose.y = floor.counter.y
    doing = { kind: 'idle', until: performance.now() + 2500 }
    done()
  }

  const enterBeat = (s: ChefShow, kind: Beat['kind']) => {
    setBubble(kind === 'cook' ? 'じゅう…' : kind === 'eat' ? 'もぐもぐ' : null)
    setProp(kind === 'serve' ? `dish-${s.outcome}` : null)
    if (kind === 'verdict') setCard({ ...OUTCOME_TEXT[s.outcome], dish: s.dish, outcome: s.outcome })
    else if (kind !== 'cheer') setCard(null)
  }

  const playShow = (now: number, play: Extract<Doing, { kind: 'show' }>) => {
    const { show: s } = play.cue
    const at = play.cue.skipped() ? null : beatAt(play.beats, now - play.at)
    if (!at) return endShow(play.cue)
    const { beat, u: k } = at
    const t = now - play.at
    if (play.beat !== beat) {
      play.beat = beat
      enterBeat(s, beat.kind)
    }
    switch (beat.kind) {
      case 'walk': {
        const e = reducedMotion() ? 1 : k
        pose.x = play.from.x + (floor.counter.x - play.from.x) * e
        pose.y = play.from.y + (floor.counter.y - play.from.y) * e
        if (Math.abs(floor.counter.x - play.from.x) > 2) pose.dir = floor.counter.x > play.from.x ? 1 : -1
        return setFrame(Math.floor(t / 200) % 2 ? WALK_B : WALK_A)
      }
      case 'cook':
        pose.dir = 1
        return setFrame(Math.floor(t / 280) % 2 ? COOK_B : COOK_A)
      case 'serve':
        pose.dir = 1
        return setFrame(IDLE_A)
      case 'eat':
        return setFrame(EAT)
      case 'verdict':
        return setFrame(Math.floor(t / 400) % 2 ? IDLE_B : IDLE_A)
      case 'cheer': {
        const cycle = (t % 700) / 700
        const popped = cycle > 0.35
        if (popped && !reducedMotion()) pose.lift = Math.sin(((cycle - 0.35) / 0.65) * Math.PI) * 12 * u
        return setFrame(popped ? POP : WIND)
      }
    }
  }

  const settle = (next: Resident | null) => {
    living = next
    if (!next) {
      shown = null
      setSprite(null)
      return
    }
    if (next.atCounter) Object.assign(pose, floor.counter, { dir: 1 })
    if (doing.kind !== 'show') doing = { kind: 'idle', until: performance.now() + 2500 }
    show(next.sprite)
  }

  const begin = (next: ChefCue) => {
    played = next
    setTag(null)
    setCard(null)
    setBubble(null)
    setProp(null)
    show(next.show.sprite)
    doing = { kind: 'show', cue: next, beats: cookShow(next.show.outcome), at: performance.now(), from: { x: pose.x, y: pose.y }, beat: null }
  }

  const tap = () => {
    if (doing.kind === 'show' || !props.resting) return
    const reaction = reactionOf(Math.random)
    if (reaction === 'turn') pose.dir = -pose.dir
    setBubble(reaction === 'say' ? '♪' : null)
    setTag(null)
    doing = { kind: 'react', reaction, at: performance.now() }
  }

  onSettled(() => {
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      if (props.resident !== living) settle(props.resident)
      if (props.cue && props.cue !== played) begin(props.cue)
      if (tag() && now > tag()!.until) setTag(null)
      if (shown) {
        step(now, dt)
        place()
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  })

  const label = () => (props.resident?.name ? `${props.resident.name}(シェフ)` : 'シェフ')

  return (
    <Show when={sprite()}>
      {(current) => (
        <>
          <button
            ref={(e) => (el = e)}
            type="button"
            class="pointer-events-none absolute"
            aria-label={label()}
            onClick={tap}
            data-chef={current()}
          >
            <span
              class="absolute rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
              style={{ left: '18%', right: '18%', bottom: `${-4 * u}px`, height: `${8 * u}px` }}
            />
            <img
              ref={(e) => (img = e)}
              src={frameSrc(current(), IDLE_A)}
              alt=""
              draggable={false}
              class="pointer-events-none absolute inset-0 size-full max-w-none"
            />
            <span class={['absolute inset-x-[20%] top-[25%] bottom-0', props.resting && 'pointer-events-auto']} />
          </button>
          <Show when={prop()}>
            {(p) => (
              <img
                src={propSrc(p())}
                alt=""
                draggable={false}
                class="pointer-events-none absolute"
                style={{ ...propBox(p(), floor.counterTop, u), 'z-index': String(Math.round(floor.counter.y) - 1) }}
                data-chef-prop={p()}
              />
            )}
          </Show>
          <Show when={props.resting && tag()}>
            {(at) => (
              <button
                type="button"
                class="absolute z-[10001] flex min-h-11 -translate-x-1/2 items-center"
                style={{ left: `${at().x}px`, top: `${at().y}px` }}
                onClick={() => props.onOpen()}
                data-chef-tag
              >
                <span class="rounded-full border-2 border-ink bg-highlight px-3 py-1 text-xs font-black whitespace-nowrap text-ink shadow-hard-sm">
                  {props.resident?.name ? `${props.resident.name}のこと ›` : 'この子のこと ›'}
                </span>
              </button>
            )}
          </Show>
          <Show when={bubble()}>
            {(text) => (
              <div
                aria-hidden="true"
                class="pointer-events-none absolute z-[10000] -translate-x-1/2 -translate-y-full rounded-full border-2 border-ink bg-surface px-2 py-0.5 text-xs font-black text-ink"
                style={{ left: `${pose.x}px`, top: `${pose.y - HEIGHT[current()] * u - 4 * u}px` }}
              >
                {text()}
              </div>
            )}
          </Show>
          <Show when={card()}>
            {(c) => (
              <div
                role="status"
                class={[
                  'pointer-events-none absolute z-[10000] w-max max-w-[18rem] [word-break:auto-phrase] -translate-x-1/2 -translate-y-full rounded-xl border-[2.5px] border-ink px-3 py-2 text-center shadow-hard-sm',
                  c().outcome === 'great' ? 'bg-accent text-surface' : 'bg-surface text-ink',
                ]}
                style={{ left: `${floor.counter.x}px`, top: `${floor.counter.y - Math.min(HEIGHT[current()], CARD_LIFT_MAX) * u - 14 * u}px` }}
                data-chef-card={c().outcome}
              >
                <Show when={c().dish}>{(dish) => <p class="mb-0.5 text-xs font-bold">{dish()}</p>}</Show>
                <p class="font-display text-base leading-tight">{c().head}</p>
                <Show when={c().sub}>{(sub) => <p class="mt-0.5 text-xs font-bold">{sub()}</p>}</Show>
              </div>
            )}
          </Show>
        </>
      )}
    </Show>
  )
}
