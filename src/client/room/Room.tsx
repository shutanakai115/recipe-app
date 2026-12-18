import { Errored, For, Loading, Show, createMemo, createSignal, flush, onSettled } from 'solid-js'
import { monthOf } from '~/lib/calendar'
import { localToday } from '~/lib/dates'
import { MEAL_SLOTS } from '~/lib/meal-slots'
import { photoUrl } from '~/lib/photos'
import { skyBand } from '~/lib/sky-band'
import type { PlanEntry } from '~/worker/queries'
import { getDays, lastAnswer } from '../api'
import { dishInitial } from '../components/LinkBadge'
import { Masthead } from '../components/Masthead'
import { EASE_OUT } from '../motion'
import { type RoomMotion, endRoomMotion, roomMotion } from './motion'
import {
  type Camera,
  type PlacedFloorObject,
  type RoomLayout,
  cameraOn,
  cameraTransform,
  centerOf,
  fraction,
  layoutRoom,
  screenCenter,
} from './scene'
import { SKIES } from './sky'

const OPEN = { wait: 150, duration: 850, hold: 0.2, fadeFrom: 0.62, scale: 3.5 }
const PAN = { wait: 120, fadeIn: 100, duration: 360, fadeOut: 140, scale: 2, dip: 1.7 }
const SKIP_FADE = 120

export function RoomStage() {
  return (
    <Show when={roomMotion()} keyed>
      {(motion) => <RoomOverlay motion={motion} />}
    </Show>
  )
}

function measure(): RoomLayout | null {
  const items = [...document.querySelectorAll<HTMLElement>('[data-tab-bar] ul > li')]
  const nav = document.querySelector<HTMLElement>('[data-tab-bar]')
  const list = nav?.querySelector('ul')
  if (!nav || !list || items.length === 0) return null
  return layoutRoom({
    width: window.innerWidth,
    height: window.innerHeight,
    tabBarHeight: nav.getBoundingClientRect().height,
    tabsWidth: list.getBoundingClientRect().width,
    tabCenters: items.map((li) => {
      const r = li.getBoundingClientRect()
      return r.left + r.width / 2
    }),
  })
}

const ready = (root: HTMLElement, budget: number) =>
  Promise.race([
    Promise.all([...root.querySelectorAll('img[data-room-asset]')].map((img) => (img as HTMLImageElement).decode())).then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), budget)),
  ])

function RoomOverlay(props: { motion: RoomMotion }) {
  const [layout, setLayout] = createSignal<RoomLayout | null>(null)
  let root: HTMLDivElement | undefined
  let world: HTMLDivElement | undefined
  let running: Animation[] = []
  let ended = false
  let skipped = false

  const end = () => {
    if (ended) return
    ended = true
    if (props.motion.kind === 'pan') props.motion.go()
    endRoomMotion()
  }

  const skip = () => {
    if (ended || skipped || !root) return
    skipped = true
    for (const a of running) a.pause()
    if (props.motion.kind === 'pan') props.motion.go()
    const fade = root.animate([{ opacity: getComputedStyle(root).opacity }, { opacity: 0 }], {
      duration: SKIP_FADE,
      fill: 'forwards',
    })
    void fade.finished.then(end, end)
  }

  const play = async (room: RoomLayout) => {
    if (!root || !world) return end()
    const focus = room.focus
    const motion = props.motion
    if (motion.kind === 'open') {
      const tv = room.floor.find((o) => o.object.tab === '/')
      world.style.visibility = 'hidden'
      if (!tv || !(await ready(root, OPEN.wait))) return end()
      if (skipped) return
      world.style.visibility = ''
      const start: Camera = { x: 0, y: 0, scale: 1 }
      const close = cameraOn(screenCenter(tv), OPEN.scale, focus)
      running = [
        world.animate(
          [
            { transform: cameraTransform(start), offset: 0 },
            { transform: cameraTransform(start), offset: OPEN.hold, easing: 'cubic-bezier(.55,0,.75,.45)' },
            { transform: cameraTransform(close), offset: 1 },
          ],
          { duration: OPEN.duration, fill: 'forwards' },
        ),
        root.animate(
          [
            { opacity: 1, offset: 0 },
            { opacity: 1, offset: OPEN.fadeFrom },
            { opacity: 0, offset: 1 },
          ],
          { duration: OPEN.duration, fill: 'forwards' },
        ),
      ]
      await Promise.all(running.map((a) => a.finished)).catch(() => undefined)
      return end()
    }
    const from = room.floor.find((o) => o.object.tab === motion.from)
    const to = room.floor.find((o) => o.object.tab === motion.to)
    if (!from || !to || !(await ready(root, PAN.wait))) return end()
    if (skipped) return
    const a = centerOf(from)
    const b = centerOf(to)
    const startCam = cameraOn(a, PAN.scale, focus)
    world.style.transform = cameraTransform(startCam)
    const fadeIn = root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PAN.fadeIn, fill: 'forwards' })
    running = [fadeIn]
    await fadeIn.finished.catch(() => undefined)
    if (ended || skipped) return
    motion.go()
    const pan = world.animate(
      [
        { transform: cameraTransform(startCam) },
        { transform: cameraTransform(cameraOn({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, PAN.dip, focus)) },
        { transform: cameraTransform(cameraOn(b, PAN.scale, focus)) },
      ],
      { duration: PAN.duration, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' },
    )
    running = [pan]
    await pan.finished.catch(() => undefined)
    if (ended || skipped) return
    const fadeOut = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PAN.fadeOut, easing: EASE_OUT, fill: 'forwards' })
    running = [fadeOut]
    await fadeOut.finished.catch(() => undefined)
    end()
  }

  onSettled(() => {
    const frame = requestAnimationFrame(() => {
      const room = measure()
      if (!room) return end()
      setLayout(room)
      flush()
      void play(room)
    })
    return () => {
      ended = true
      cancelAnimationFrame(frame)
      for (const a of running) a.cancel()
    }
  })

  return (
    <div
      ref={(el) => (root = el)}
      aria-hidden="true"
      class="fixed inset-0 z-[19] overflow-hidden bg-wall"
      style={{ opacity: props.motion.kind === 'pan' ? 0 : 1 }}
      onPointerDown={skip}
      data-room={props.motion.kind}
    >
      <div ref={(el) => (world = el)} class="absolute inset-0 origin-top-left will-change-transform">
        <Show when={layout()}>{(room) => <RoomScene room={room()} />}</Show>
      </div>
    </div>
  )
}

function RoomScene(props: { room: RoomLayout }) {
  const sky = SKIES[skyBand(new Date().getHours())]
  return (
    <>
      <div class="tile-wall absolute -inset-x-[600px] -top-[600px]" style={{ height: `${props.room.floorY + 600}px` }} />
      <div
        class="wood-counter absolute -inset-x-[600px] h-[1200px] border-t-[3px] border-ink"
        style={{ top: `${props.room.floorY}px` }}
      />
      <div
        class="absolute"
        style={{
          left: `${props.room.sign.x}px`,
          top: `${props.room.sign.y}px`,
          transform: `translate(-50%, -50%) scale(${props.room.unit * 1.3})`,
        }}
      >
        <Masthead />
      </div>
      <For each={props.room.wall}>
        {(placed) => (
          <div class="absolute" style={box(placed)} data-room-object={placed.id}>
            <Show when={placed.object.sky}>
              {(rect) => <div class="absolute" style={{ ...fraction(rect(), placed.object.size), background: sky }} data-sky />}
            </Show>
            <img data-room-asset src={placed.object.src} alt="" draggable={false} class="absolute inset-0 size-full" />
          </div>
        )}
      </For>
      <For each={props.room.floor}>
        {(placed) => (
          <>
            <div
              class="absolute rounded-[50%] bg-[radial-gradient(circle,rgb(42_29_21/0.45)_1px,transparent_1.4px)] bg-size-[4px_4px]"
              style={{
                left: `${placed.x + placed.w * 0.06}px`,
                top: `${placed.y + placed.h - 5 * props.room.unit}px`,
                width: `${placed.w * 0.88}px`,
                height: `${9 * props.room.unit}px`,
              }}
            />
            <div class="absolute" style={box(placed)} data-room-object={placed.id}>
              <img data-room-asset src={placed.object.src} alt="" draggable={false} class="absolute inset-0 size-full" />
              <Show when={placed.object.screen}>
                <TvScreen placed={placed} />
              </Show>
            </div>
          </>
        )}
      </For>
    </>
  )
}

const box = (r: { x: number; y: number; w: number; h: number }) => ({
  left: `${r.x}px`,
  top: `${r.y}px`,
  width: `${r.w}px`,
  height: `${r.h}px`,
})

function TvScreen(props: { placed: PlacedFloorObject }) {
  const object = () => props.placed.object
  const lamp = () => {
    const l = object().lamp
    if (!l) return null
    const [w, h] = object().size
    return { left: `${((l.cx - l.r) / w) * 100}%`, top: `${((l.cy - l.r) / h) * 100}%`, width: `${((2 * l.r) / w) * 100}%` }
  }
  return (
    <>
      <div
        class="absolute overflow-hidden rounded-[16%/19%] bg-ink [container-type:size]"
        style={fraction(object().screen!, object().size)}
        data-tv-screen
      >
        <Errored fallback={null}>
          <Loading fallback={null}>
            <TonightOnTv />
          </Loading>
        </Errored>
        <div class="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgb(0_0_0/0.2)_0_1px,transparent_1px_3px),radial-gradient(ellipse_at_center,transparent_55%,rgb(40_20_8/0.55)_100%)] shadow-[inset_0_0_6px_rgb(40_20_8/0.5)]" />
      </div>
      <Show when={lamp()}>
        {(style) => (
          <div
            class="absolute flex aspect-square items-center justify-center rounded-full border border-ink bg-accent"
            style={style()}
            data-tv-lamp
          >
            <svg viewBox="0 0 24 24" class="size-[78%]">
              <path d="M3 12 Q12 4 21 12 Q12 20 3 12Z" fill="var(--color-surface)" stroke="var(--color-ink)" stroke-width="2.2" />
              <path d="M3 12 Q12 4 21 12Z" fill="var(--color-ink)" />
              <circle cx="15" cy="14" r="2.6" fill="var(--color-ink)" />
            </svg>
          </div>
        )}
      </Show>
    </>
  )
}

const slotOrder = (plan: PlanEntry) => (plan.meal === 'dinner' ? -1 : plan.meal ? MEAL_SLOTS.indexOf(plan.meal) : MEAL_SLOTS.length)

function TonightOnTv() {
  const today = localToday()
  const data = createMemo(() => getDays(monthOf(today)), lastAnswer(getDays, monthOf(today)))
  const plan = () =>
    data()
      .plans.filter((p) => p.plannedOn === today && p.outcome === null)
      .sort((a, b) => slotOrder(a) - slotOrder(b) || Number(!a.photoKey) - Number(!b.photoKey))[0]
  return (
    <Show when={plan()}>
      {(p) => (
        <Show
          when={p().photoKey}
          fallback={
            <span class="flex size-full items-center justify-center bg-chalkboard font-display text-[50cqh] text-surface">
              {dishInitial(p().dishName, p().referenceUrl)}
            </span>
          }
        >
          {(key) => <img src={photoUrl(key(), 'thumb')} alt="" class="size-full object-cover" />}
        </Show>
      )}
    </Show>
  )
}
