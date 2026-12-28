import { Show, createSignal, onSettled } from 'solid-js'
import type { FormId, Outcome } from '~/lib/chef'
import { type Beat, type Growing, type Reaction, type Sprite, cookShow, reactionOf, spriteOf } from '~/lib/chef-show'
import { getChef } from '../api'
import { reducedMotion } from '../motion'
import type { PlacedFloorObject, RoomLayout } from './scene'

export type ChefShow = { outcome: Outcome; growing: Growing; before: Sprite; after: Sprite; dish: string | null }
export type ChefCue = { show: ChefShow; skipped: () => boolean; done: () => void }

type Turn = { outcome: Outcome; evolved: { form: FormId } | 'graduated' | null }

export function chefShowOf(turn: Turn, before: FormId | null, dish: string | null): ChefShow {
  const grown = turn.evolved === 'graduated' ? 'baby' : turn.evolved && spriteOf(turn.evolved.form)
  const was = before ? spriteOf(before) : (grown ?? 'baby')
  const growing = turn.evolved === 'graduated' ? 'graduated' : turn.evolved ? 'grew' : null
  return { outcome: turn.outcome, growing, before: was, after: grown ?? was, dish }
}

const HEIGHT: Record<Sprite, number> = {
  baby: 70,
  toddler: 95,
  'toddler-calm': 95,
  'apprentice-night': 115,
  'apprentice-adventure': 115,
  'apprentice-devoted': 115,
  'apprentice-together': 115,
  cook: 135,
  'cook-night-calm': 203,
  'cook-adventure-lively': 171,
  'cook-adventure-calm': 120,
  'cook-devoted-lively': 155,
  'cook-devoted-calm': 83,
  'cook-together-lively': 173,
  'cook-together-calm': 156,
  watcher: 150,
  devotee: 136,
  nightKing: 149,
  wanderer: 173,
  exploder: 104,
  duo: 148,
}
const ASPECT: Record<Sprite, number> = {
  baby: 165 / 176,
  toddler: 168 / 215,
  'toddler-calm': 220 / 199,
  'apprentice-night': 270 / 246,
  'apprentice-adventure': 312 / 235,
  'apprentice-devoted': 206 / 237,
  'apprentice-together': 244 / 249,
  cook: 230 / 277,
  'cook-night-calm': 254 / 416,
  'cook-adventure-lively': 348 / 350,
  'cook-adventure-calm': 354 / 246,
  'cook-devoted-lively': 350 / 318,
  'cook-devoted-calm': 284 / 171,
  'cook-together-lively': 482 / 355,
  'cook-together-calm': 306 / 321,
  watcher: 140 / 303,
  devotee: 216 / 280,
  nightKing: 342 / 306,
  wanderer: 352 / 355,
  exploder: 270 / 213,
  duo: 302 / 303,
}
const GLIDES: ReadonlySet<Sprite> = new Set(['watcher'])

const IDLE_A = 1
const IDLE_B = 2
const WALK_A = 3
const WALK_B = 4
const WIND = 5
const POP = 6
const COOK_A = 7
const COOK_B = 8
const EAT = 9
const MEAL_W: Record<Sprite, number> = {
  baby: 206 / 165,
  toddler: 240 / 168,
  'toddler-calm': 220 / 220,
  'apprentice-night': 300 / 270,
  'apprentice-adventure': 330 / 312,
  'apprentice-devoted': 278 / 206,
  'apprentice-together': 348 / 244,
  cook: 310 / 230,
  'cook-night-calm': 346 / 254,
  'cook-adventure-lively': 348 / 348,
  'cook-adventure-calm': 354 / 354,
  'cook-devoted-lively': 366 / 350,
  'cook-devoted-calm': 284 / 284,
  'cook-together-lively': 482 / 482,
  'cook-together-calm': 306 / 306,
  watcher: 200 / 140,
  devotee: 302 / 216,
  nightKing: 358 / 342,
  wanderer: 352 / 352,
  exploder: 274 / 270,
  duo: 302 / 302,
}

const frameSrc = (sprite: Sprite, frame: number) => `/room/chef/${sprite}-${frame}.webp`

type Prop = `dish-${Outcome}`
const PROP_PX: Record<Prop, [number, number]> = {
  'dish-plain': [75, 54],
  'dish-burnt': [75, 78],
  'dish-great': [75, 79],
}
const PX_PER_UNIT = 277 / 135
const propSrc = (prop: Prop) => `/room/chef/${prop}.webp`

const preload = (sprite: Sprite) => {
  for (let frame = 1; frame <= EAT; frame++) new Image().src = frameSrc(sprite, frame)
  for (const prop of Object.keys(PROP_PX) as Prop[]) new Image().src = propSrc(prop)
}

export function preloadChef() {
  void getChef()
    .then((chef) => preload(spriteOf(chef.form)))
    .catch(() => undefined)
}

const OUTCOME_TEXT: Record<Outcome, { head: string; sub: string | null }> = {
  burnt: { head: 'ちょっと焦げた', sub: 'でも、ぜんぶ食べた' },
  plain: { head: 'ふつうにできた', sub: null },
  great: { head: '大成功!', sub: 'ほっぺが落ちそう' },
}

const GROWN_TEXT: Record<'grew' | 'graduated', string> = {
  grew: 'すがたが変わった!',
  graduated: 'お店を出しに旅立った。新しい子が来た',
}

const REACT_MS = { wind: 260, total: 1100 }

type Point = { x: number; y: number }
type Doing =
  | { kind: 'idle'; until: number }
  | { kind: 'walk'; to: Point }
  | { kind: 'react'; reaction: Reaction; at: number }
  | { kind: 'show'; cue: ChefCue; beats: Beat[]; at: number; from: Point; beat: Beat | null }

type Floor = { spot: () => Point; counter: Point; counterTop: Point; blocked: (p: Point) => boolean }

function floorOf(room: RoomLayout): Floor {
  const u = room.unit
  const feet = (o: PlacedFloorObject) => o.y + o.h
  const back = room.floor.filter((o) => o.object.row === 'back')
  const top = Math.max(...back.map(feet)) + 24 * u
  const bottom = room.area.h - 24 * u
  const left = Math.min(...room.floor.map((o) => o.x)) + 24 * u
  const right = Math.max(...room.floor.map((o) => o.x + o.w)) - 24 * u
  const blocked = (p: Point) =>
    room.floor.some((o) => p.x > o.x - 6 * u && p.x < o.x + o.w + 6 * u && p.y > feet(o) - 30 * u && p.y < feet(o) + 12 * u)
  const counter = room.floor.find((o) => o.id === 'counter')!
  return {
    counter: { x: counter.x + counter.w / 2, y: feet(counter) + 24 * u },
    counterTop: { x: counter.x + counter.w * 0.82, y: counter.y + counter.h * 0.57 },
    blocked,
    spot: () => {
      for (let i = 0; i < 60; i++) {
        const p = { x: left + Math.random() * (right - left), y: top + Math.random() * (bottom - top) }
        if (!blocked(p)) return p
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

export function ChefActor(props: { room: RoomLayout; cue: ChefCue | null; resting: boolean }) {
  const room = props.room
  const u = room.unit
  const floor = floorOf(room)
  const [sprite, setSprite] = createSignal<Sprite | null>(null)
  const [name, setName] = createSignal('')
  const [card, setCard] = createSignal<{ dish?: string | null; head: string; sub: string | null; outcome: Outcome | 'grown' } | null>(null)
  const [bubble, setBubble] = createSignal<string | null>(null)
  const [glowing, setGlowing] = createSignal(false)
  const [prop, setProp] = createSignal<Prop | null>(null)
  let shown: Sprite | null = null
  let el: HTMLButtonElement | undefined
  let img: HTMLImageElement | undefined
  const pose = { ...floor.spot(), dir: 1, lift: 0 }
  let doing: Doing = { kind: 'idle', until: 0 }
  let played: ChefCue | null = null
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
        return rest(now)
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

  const endShow = ({ show: s, done }: ChefCue) => {
    if (shown !== s.after) show(s.after)
    setGlowing(false)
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
    setGlowing(kind === 'glow')
    setProp(kind === 'serve' ? `dish-${s.outcome}` : null)
    if (kind === 'verdict') setCard({ ...OUTCOME_TEXT[s.outcome], dish: s.dish, outcome: s.outcome })
    else if (kind === 'reveal') {
      if (shown !== s.after) show(s.after)
      setCard({ head: GROWN_TEXT[s.growing!], sub: null, outcome: 'grown' })
    } else if (kind !== 'cheer') setCard(null)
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
      case 'cheer':
      case 'reveal': {
        const cycle = (t % 700) / 700
        const popped = cycle > 0.35
        if (popped && !reducedMotion()) pose.lift = Math.sin(((cycle - 0.35) / 0.65) * Math.PI) * 12 * u
        return setFrame(popped ? POP : WIND)
      }
      case 'glow':
        return setFrame(Math.floor(t / 160) % 2 ? IDLE_B : IDLE_A)
    }
  }

  const begin = (next: ChefCue) => {
    played = next
    setCard(null)
    setBubble(null)
    setProp(null)
    show(next.show.before)
    doing = { kind: 'show', cue: next, beats: cookShow(next.show.outcome, next.show.growing), at: performance.now(), from: { x: pose.x, y: pose.y }, beat: null }
  }

  const tap = () => {
    if (doing.kind === 'show' || !props.resting) return
    const reaction = reactionOf(Math.random)
    if (reaction === 'turn') pose.dir = -pose.dir
    setBubble(reaction === 'say' ? '♪' : null)
    doing = { kind: 'react', reaction, at: performance.now() }
  }

  onSettled(() => {
    let frame = 0
    let last = performance.now()
    getChef()
      .then((chef) => {
        setName(chef.name)
        if (!played) show(spriteOf(chef.form))
      })
      .catch(() => undefined)
    const tick = (now: number) => {
      const dt = Math.min(64, now - last)
      last = now
      if (props.cue && props.cue !== played) begin(props.cue)
      if (shown) {
        step(now, dt)
        place()
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  })

  const propBox = (p: Prop) => {
    const [w, h] = PROP_PX[p].map((px) => (px / PX_PER_UNIT) * u) as [number, number]
    return { left: `${floor.counterTop.x - w / 2}px`, top: `${floor.counterTop.y - h}px`, width: `${w}px`, height: `${h}px` }
  }

  const label = () => (name() ? `${name()}(シェフ)` : 'シェフ')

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
            data-chef-glow={glowing() ? '' : undefined}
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
              class={[
                'pointer-events-none absolute inset-0 size-full max-w-none transition-[filter] duration-300',
                glowing() && 'animate-pulse brightness-[1.8] drop-shadow-[0_0_14px_#fff6d8]',
              ]}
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
                style={{ ...propBox(p()), 'z-index': String(Math.round(floor.counter.y) - 1) }}
                data-chef-prop={p()}
              />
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
                  c().outcome === 'great' || c().outcome === 'grown' ? 'bg-accent text-surface' : 'bg-surface text-ink',
                ]}
                style={{ left: `${floor.counter.x}px`, top: `${floor.counter.y - HEIGHT[current()] * u - 14 * u}px` }}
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
