import { For, Show, createSignal, onSettled, untrack } from 'solid-js'
import { type SceneBeat, arrivalBeats, farewellBeats, growthBeats, pressedTo, settled } from '~/lib/chef-beats'
import { spriteOf } from '~/lib/chef-show'
import type { FrameColor } from '~/lib/chef-scenes'
import { photoUrl } from '~/lib/photos'
import { client, errorMessage, send } from '../api'
import { Button } from '../components/Button'
import { Sheet } from '../components/Sheet'
import { TextInput } from '../components/TextInput'
import { animate, reducedMotion } from '../motion'
import { type Camera, type Rect, type RoomLayout, counterSpots, photoSpot } from './scene'
import type { ChefView, SceneView } from '~/worker/chef'
import { type Card, type Look, drawnBy, memoriesOf, stageOf, wiggle } from './scene-play'
import { ASPECT, COOK_A, HEIGHT, IDLE_A, MEAL_W, frameSrc, preload, propBox, propSrc } from './sprites'

type Place = { x: number; y: number }
export type Hud = { bubble: (Place & { text: string }) | null; card: (Place & Card) | null; ask: 'open' | 'thank' | 'name' | null }
export const QUIET: Hud = { bubble: null, card: null, ask: null }

export type SceneCue = {
  scene: SceneView
  opened: boolean
  near: Rect
  name: () => string
  aim: (camera: Camera) => void
  tell: (hud: Hud) => void
  hang: () => void
  ended: () => boolean
  done: () => void
  press?: (from: 'room' | 'button') => void
}

const beatsOf = ({ scene, opened }: SceneCue): SceneBeat[] => {
  if (scene.kind === 'arrived') return arrivalBeats(opened)
  return scene.kind === 'grew' ? growthBeats() : farewellBeats(memoriesOf(scene))
}

const ASKS: Record<string, Hud['ask']> = { bundle: 'open', farewell: 'thank', naming: 'name' }
const LAYER = { tint: 19000, dim: 20000, spot: 20001, shade: 20002, burst: 20005, chef: 20010 }

export function Bundle(props: { room: RoomLayout; open?: boolean; ref?: (el: HTMLDivElement) => void }) {
  const room = untrack(() => props.room)
  const u = room.unit
  const { counter } = counterSpots(room)
  const cloth = {
    fill: 'var(--color-surface)',
    stroke: 'var(--color-ink)',
    'stroke-width': '3.5',
    'stroke-linejoin': 'round',
    'stroke-linecap': 'round',
  } as const
  return (
    <div
      ref={(el) => props.ref?.(el)}
      class="pointer-events-none absolute origin-[50%_95%]"
      style={{
        left: `${counter.x - 48 * u}px`,
        top: `${counter.y - 67 * u}px`,
        width: `${96 * u}px`,
        height: `${80 * u}px`,
        'z-index': Math.round(counter.y) + (props.open ? 0 : 30),
      }}
      data-chef-bundle={props.open ? 'open' : 'shut'}
    >
      <svg viewBox="0 0 120 100" class="size-full overflow-visible" aria-hidden="true">
        <Show
          when={props.open}
          fallback={
            <>
              <path {...cloth} d="M60 26C28 30 8 58 12 80Q14 95 60 95T108 80C112 58 92 30 60 26Z" />
              <path {...cloth} d="M60 28C44 8 30 4 24 12S38 32 58 32C82 32 98 20 94 11S74 8 60 28Z" />
              <path {...cloth} fill="none" stroke-width="2.5" d="M34 50Q30 66 36 78M60 40Q56 58 60 72M86 50Q92 64 85 78" />
              <path {...cloth} fill="var(--color-done)" d="M50 27h20v11H50Z" />
            </>
          }
        >
          <path {...cloth} d="M4 88Q18 74 34 82Q48 72 62 80Q80 71 92 81Q108 74 116 88Q100 99 78 94Q60 101 42 94Q20 100 4 88Z" />
        </Show>
      </svg>
    </div>
  )
}

export function RestingBundle(props: { room: RoomLayout; onOpen: () => void }) {
  let el: HTMLDivElement | undefined
  const room = untrack(() => props.room)
  const u = room.unit
  const { counter } = counterSpots(room)
  onSettled(() => {
    const still = reducedMotion()
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      if (el) el.style.transform = `rotate(${wiggle(still, now - start, 2200)}deg)`
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  })
  return (
    <>
      <Bundle room={room} ref={(node) => (el = node)} />
      <button
        type="button"
        class="absolute"
        style={{
          left: `${counter.x - 44 * u}px`,
          top: `${counter.y - 64 * u}px`,
          width: `${88 * u}px`,
          height: `${76 * u}px`,
          'z-index': Math.round(counter.y) + 31,
        }}
        aria-label="包みをひらく"
        onClick={() => props.onOpen()}
      />
    </>
  )
}

const FRAME_BG: Record<FrameColor, string> = {
  sage: 'var(--color-done)',
  tomato: 'var(--color-accent)',
  sky: '#6f9fb5',
  rose: '#e39aa0',
  walnut: 'var(--color-shelf-board)',
}

export function WallPhotos(props: {
  room: RoomLayout
  photos: ChefView['wall']
  fresh: string | null
  onOpen?: (chefId: string) => void
}) {
  const room = untrack(() => props.room)
  const u = room.unit
  return (
    <For keyed={(p) => p.chefId} each={props.photos}>
      {(photo) => {
        const spot = photoSpot(room, untrack(() => photo().slot))
        const fresh = untrack(() => photo().chefId === props.fresh)
        let el: HTMLButtonElement | undefined
        onSettled(() => {
          if (fresh) animate(el!, [{ opacity: 0 }, { opacity: 1 }], { duration: 1400 })
        })
        return (
          <button
            type="button"
            ref={(node) => (el = node)}
            class="absolute flex flex-col bg-surface"
            style={{
              left: `${spot.x}px`, top: `${spot.y}px`, width: `${spot.w}px`, height: `${spot.h}px`, padding: `${3 * u}px`,
              border: `${2.2 * u}px solid var(--color-ink)`,
              'border-radius': `${3 * u}px`,
              'box-shadow': `0 0 0 ${2.5 * u}px ${FRAME_BG[photo().color]}, 0 0 0 ${4.5 * u}px var(--color-ink)`,
            }}
            disabled={!props.onOpen}
            aria-label={photo().name ? `旅立った${photo().name}の写真` : '旅立ったシェフの写真'}
            onClick={() => props.onOpen?.(photo().chefId)}
            data-wall-photo={photo().color}
          >
            <div class="flex min-h-0 flex-1 items-end justify-center overflow-hidden bg-highlight">
              <img src={frameSrc(spriteOf(photo().form), IDLE_A)} alt="" draggable={false} class="max-h-[94%] max-w-[92%]" />
            </div>
            <Show when={photo().name}>
              {(name) => (
                <p
                  class="overflow-hidden text-center font-black whitespace-nowrap text-ink"
                  style={{ 'font-size': `${Math.min(8, 29 / name().length) * u}px`, 'line-height': `${12 * u}px` }}
                >
                  {name()}
                </p>
              )}
            </Show>
          </button>
        )
      }}
    </For>
  )
}

export function SceneStage(props: { room: RoomLayout; cue: SceneCue }) {
  const cue = untrack(() => props.cue)
  const room = untrack(() => props.room)
  const { scene } = cue
  const slot = scene.kind === 'graduated' ? scene.photo.slot : 0
  const still = reducedMotion()
  const stage = stageOf(room, cue.near, slot, still, cue.name)
  const drawn = drawnBy(scene, room)
  const beats = still ? settled(beatsOf(cue)) : beatsOf(cue)
  const { u, look, at } = stage
  const [bundle, setBundle] = createSignal<Look['bundle']>(null)
  const parts: Partial<Record<'chef' | 'bundle' | 'dim' | 'spot' | 'print' | 'burst' | 'dish' | 'tint', HTMLElement | SVGElement>> = {}
  let chefImg: HTMLImageElement | undefined
  let shadeImg: HTMLImageElement | undefined
  let index = 0
  let began = performance.now()
  let told = ''
  let hung = false

  const swap = (img: HTMLImageElement, src: string) => img.getAttribute('src') === src || img.setAttribute('src', src)

  const drawChef = () => {
    const el = parts.chef
    if (!el || !chefImg) return
    el.style.display = look.sprite ? '' : 'none'
    if (!look.sprite) return
    const h = HEIGHT[look.sprite] * u
    const w = h * ASPECT[look.sprite]
    const wide = look.frame >= COOK_A ? MEAL_W[look.sprite] : 1
    swap(chefImg, frameSrc(look.sprite, look.frame))
    Object.assign(el.style, {
      left: `${look.x - w / 2}px`, top: `${look.y - h - look.lift}px`, width: `${w}px`, height: `${h}px`,
      zIndex: String(look.dim > 0 ? LAYER.chef : Math.round(look.y) + 1),
    })
    Object.assign(chefImg.style, {
      left: `${(1 - wide) * 50}%`, width: `${wide * 100}%`,
      transform: `scale(${look.dir * look.sx}, ${look.sy})`,
      filter: look.dark ? 'brightness(0)' : '',
    })
  }

  const drawShade = () => {
    if (!shadeImg) return
    const { shade } = look
    shadeImg.style.opacity = String(shade?.op ?? 0)
    if (!shade) return
    const w = shade.h * ASPECT[shade.sprite]
    swap(shadeImg, frameSrc(shade.sprite, shade.frame))
    Object.assign(shadeImg.style, {
      left: `${shade.x - w / 2}px`, top: `${shade.y - shade.h}px`, width: `${w}px`, height: `${shade.h}px`,
      transform: `scale(${shade.sx}, ${shade.sy})`,
      filter: shade.lit ? '' : 'brightness(0)',
    })
  }

  const fade = (part: keyof typeof parts, opacity: number) => parts[part] && (parts[part].style.opacity = String(opacity))

  const tellHud = (ask: Hud['ask']) => {
    const { camera } = look
    const onScreen = (p: Place) => ({ x: camera.x + camera.scale * p.x, y: camera.y + camera.scale * p.y })
    const headUp = look.sprite ? HEIGHT[look.sprite] * u + look.lift : 70 * u
    const head = onScreen({ x: look.x, y: look.y - headUp })
    const above = { x: head.x, y: Math.max(110, head.y - 12) }
    const card = look.card && { ...look.card, ...(look.card.at ?? above) }
    const hud: Hud = { bubble: look.bubble ? { ...above, text: look.bubble } : null, card, ask }
    const key = JSON.stringify(hud)
    if (key === told) return
    told = key
    cue.tell(hud)
  }

  const draw = (ask: Hud['ask']) => {
    cue.aim(look.camera)
    if (bundle() !== look.bundle) setBundle(look.bundle)
    if (parts.bundle) parts.bundle.style.transform = `translateY(${-look.hop}px) rotate(${look.tilt}deg)`
    drawChef()
    drawShade()
    for (const part of ['dim', 'spot', 'print', 'dish', 'tint'] as const) fade(part, look[part])
    if (parts.spot) parts.spot.style.left = `${at.x + (look.spotX - 145) * u}px`
    fade('burst', look.burst > 0 && look.burst < 1 ? 1 : 0)
    if (parts.burst && look.sprite) {
      const h = HEIGHT[look.sprite]
      Object.assign(parts.burst.style, {
        left: `${look.x}px`, top: `${look.y - (h / 2) * u}px`,
        transform: `scale(${(0.7 + 0.55 * look.burst) * Math.max(0.8, h / 120) * u})`,
      })
    }
    if (look.hung && !hung) {
      hung = true
      cue.hang()
    }
    tellHud(ask)
  }

  const enter = () => {
    const beat = beats[index]
    began = performance.now()
    if (beat) drawn[beat.kind]?.enter?.(stage, beat)
  }

  const finishBeat = () => {
    const beat = beats[index]!
    if (beat.ms !== null) drawn[beat.kind]?.step?.(stage, 1, beat.ms, beat)
  }

  const goTo = (next: number) => {
    while (index < next) {
      finishBeat()
      index++
      enter()
    }
  }

  cue.press = (from) => {
    const beat = beats[index]
    if (!beat || (beat.ms === null && from === 'room' && beat.kind !== 'bundle')) return
    goTo(pressedTo(beats, index))
  }

  onSettled(() => {
    if (scene.kind === 'arrived') preload('baby')
    if (scene.kind === 'grew') for (const form of [scene.from, scene.to.form]) preload(spriteOf(form))
    if (scene.kind === 'graduated') for (const sprite of [spriteOf(scene.form), ...scene.album.map((k) => k.sprite)]) preload(sprite)
    enter()
    let frame = requestAnimationFrame(function tick(now) {
      if (cue.ended()) return
      for (let beat = beats[index]; beat && beat.ms !== null && now - began >= beat.ms; beat = beats[index]) goTo(index + 1)
      const beat = beats[index]
      if (!beat) {
        cue.tell(QUIET)
        return cue.done()
      }
      const t = Math.max(0, now - began)
      drawn[beat.kind]?.step?.(stage, beat.ms === null ? 0 : t / beat.ms, t, beat)
      draw(beat.ms === null ? ASKS[beat.kind]! : null)
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  })

  const dish = scene.kind === 'graduated' ? scene.dish : null
  const flood = 'pointer-events-none absolute -inset-[600px] opacity-0'
  return (
    <div aria-hidden="true" data-chef-scene={scene.kind}>
      <Show when={bundle()}>{(state) => <Bundle room={room} open={state() === 'open'} ref={(el) => (parts.bundle = el)} />}</Show>
      <div ref={(el) => (parts.chef = el)} class="pointer-events-none absolute" style={{ display: 'none' }}>
        <span
          class="absolute rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
          style={{ left: '18%', right: '18%', bottom: `${-4 * u}px`, height: `${8 * u}px`, display: scene.kind === 'arrived' ? 'none' : '' }}
        />
        <img
          ref={(el) => (chefImg = el)}
          alt=""
          draggable={false}
          class="absolute inset-0 size-full max-w-none origin-[50%_100%]"
        />
      </div>
      <img
        ref={(el) => (parts.dish = el)}
        src={propSrc('dish-great')}
        alt=""
        draggable={false}
        class="pointer-events-none absolute opacity-0"
        style={{ ...propBox('dish-great', counterSpots(room).counterTop, u), 'z-index': Math.round(at.y) - 1 }}
      />
      <div
        ref={(el) => (parts.tint = el)}
        class={[flood, 'bg-[#26304a] mix-blend-multiply']}
        style={{ 'z-index': LAYER.tint }}
      />
      <div ref={(el) => (parts.dim = el)} class={[flood, 'bg-ink']} style={{ 'z-index': LAYER.dim }} />
      <div
        ref={(el) => (parts.spot = el)}
        class="pointer-events-none absolute rounded-full bg-highlight opacity-0"
        style={{ top: `${at.y - 349 * u}px`, width: `${290 * u}px`, height: `${290 * u}px`, 'z-index': LAYER.spot }}
      />
      <img
        ref={(el) => (shadeImg = el)}
        alt=""
        draggable={false}
        class="pointer-events-none absolute max-w-none origin-[50%_100%] opacity-0"
        style={{ 'z-index': LAYER.shade }}
      />
      <Show when={dish}>
        {(kept) => (
          <div
            ref={(el) => (parts.print = el)}
            class="pointer-events-none absolute flex -rotate-3 items-center justify-center rounded-[4px] border-ink bg-white opacity-0"
            style={{
              left: `${at.x - 123 * u}px`, top: `${at.y - 267 * u}px`, width: `${186 * u}px`, height: `${186 * u}px`,
              padding: `${9 * u}px`, 'border-width': `${3 * u}px`, 'z-index': LAYER.shade,
            }}
            data-farewell-dish={kept().photoKey ? 'photo' : 'drawing'}
          >
            <Show
              when={kept().photoKey}
              fallback={<img src={propSrc('dish-great')} alt="" draggable={false} class="w-[62%]" />}
            >
              {(key) => <img src={photoUrl(key(), 'thumb')} alt="" draggable={false} class="size-full border border-ink object-cover" />}
            </Show>
          </div>
        )}
      </Show>
      <svg
        ref={(el) => (parts.burst = el)}
        width="1"
        height="1"
        class="pointer-events-none absolute overflow-visible opacity-0"
        style={{ 'z-index': LAYER.burst }}
      >
        {Array.from({ length: 12 }, (_, i) => {
          const [near, far] = i % 2 ? [78, 92] : [72, 104]
          const [x, y] = [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)]
          return (
            <path
              d={`M${x * near} ${y * near}L${x * far} ${y * far}`}
              stroke="var(--color-ink)"
              stroke-width="5"
              stroke-linecap="round"
            />
          )
        })}
      </svg>
    </div>
  )
}

const ASK_TEXT = { open: '押すと、ひらく', thank: 'ごちそうさま' }

export function SceneHud(props: { hud: Hud; area: { w: number; h: number }; onPress: () => void }) {
  const inside = (x: number) => Math.min(props.area.w - 120, Math.max(120, x))
  const ask = () => {
    const { ask } = props.hud
    return ask === 'open' || ask === 'thank' ? ask : null
  }
  return (
    <div class="pointer-events-none fixed inset-0 z-[26] overflow-hidden">
      <Show when={props.hud.bubble}>
        {(bubble) => (
          <p
            class="absolute w-max -translate-x-1/2 -translate-y-full rounded-full border-[2.5px] border-ink bg-surface px-3.5 py-1 text-base font-black text-ink"
            style={{ left: `${inside(bubble().x)}px`, top: `${bubble().y}px` }}
            data-scene-bubble
          >
            {bubble().text}
          </p>
        )}
      </Show>
      <Show when={props.hud.card}>
        {(card) => (
          <div
            role="status"
            class={[
              'absolute w-max max-w-[20rem] -translate-x-1/2 -translate-y-full rounded-[14px] border-[2.5px] border-ink px-4.5 py-2.5 text-center shadow-hard [word-break:auto-phrase]',
              card().bright ? 'bg-accent text-surface' : 'bg-surface text-ink',
            ]}
            style={{ left: `${inside(card().x)}px`, top: `${card().y}px` }}
            data-scene-card
          >
            <p class="font-display text-xl leading-tight">{card().head}</p>
            <p class="mt-0.5 text-sm font-bold">{card().sub}</p>
          </div>
        )}
      </Show>
      <Show when={ask()}>
        {(kind) => (
          <Button
            variant={kind() === 'thank' ? 'primary' : 'secondary'}
            size={kind() === 'thank' ? 'lg' : 'md'}
            class="pointer-events-auto absolute left-1/2 -translate-x-1/2 -translate-y-full"
            style={{ top: `${props.area.h - 16}px` }}
            onClick={() => props.onPress()}
          >
            {ASK_TEXT[kind()]}
          </Button>
        )}
      </Show>
    </div>
  )
}

export function NamingSheet(props: { name: string; onNamed: (name: string) => void; onLater: () => void }) {
  const [name, setName] = createSignal(untrack(() => props.name))
  const [saving, setSaving] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)
  const save = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving() || !name().trim()) return
    setSaving(true)
    setError(null)
    try {
      await send(() => client.api.chef.name.$put({ json: { name: name() } }))
      props.onNamed(name().trim())
    } catch (e) {
      setError(errorMessage(e))
      setSaving(false)
    }
  }
  return (
    <Sheet title="名前をつける" onClose={props.onLater}>
      <form class="flex flex-col gap-3" onSubmit={save} data-name-chef>
        <TextInput
          value={name()}
          onValueChange={(value) => setName(value)}
          maxlength={12}
          placeholder="こむぎ"
          aria-label="シェフの名前"
          autocomplete="off"
        />
        <Show when={error()}>{(message) => <p class="text-sm font-black text-accent">{message()}</p>}</Show>
        <div class="flex gap-2">
          <Button onClick={() => props.onLater()} disabled={saving()}>
            あとで
          </Button>
          <Button type="submit" variant="primary" class="flex-1" disabled={saving() || !name().trim()}>
            {saving() ? '送っています…' : 'この名前にする'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}
