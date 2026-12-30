import type { JSX } from '@solidjs/web'
import { For, Show } from 'solid-js'
import { type Broadcast, PROGRAM_NAME, type Scene, caption } from '~/lib/hige-bangumi'
import { IDLE_A, IDLE_B, EAT, POP, frameSrc } from '../room/sprites'
import { IngredientArt, POURED, SeasoningJar } from './art'

export function SceneView(props: { broadcast: Broadcast; scene: Scene }) {
  return (
    <svg
      viewBox="0 0 340 556"
      class="absolute inset-0 size-full overflow-visible"
      data-scene={props.scene.kind}
    >
      <Wall />
      <Utensils />
      <Stage broadcast={props.broadcast} scene={props.scene} />
      <Show when={caption(props.broadcast, props.scene)}>
        {(shown) => <Caption tab={shown().tab} text={shown().text} />}
      </Show>
      <Header broadcast={props.broadcast} />
    </svg>
  )
}

function Stage(props: { broadcast: Broadcast; scene: Scene }): JSX.Element {
  const { broadcast, scene } = props
  switch (scene.kind) {
    case 'opening':
      return (
        <>
          <Teacher frame={POP} x={60} y={150} size={232} />
          <Counter />
        </>
      )
    case 'ingredient':
      return (
        <>
          <Teacher frame={IDLE_A} />
          <Counter />
          <ellipse cx="248" cy="392" rx="80" ry="15" fill="#e2bd86" class="stroke-ink" stroke-width="3" />
          <g class="hige-pop motion-reduce:animate-none">
            <g transform="translate(248 336) scale(2.9)">
              <IngredientArt name={broadcast.ingredient} />
            </g>
          </g>
        </>
      )
    case 'seasoning':
      return (
        <>
          <Teacher frame={IDLE_B} />
          <Counter />
          <path
            d="M184 352H316Q312 414 250 414Q188 414 184 352Z"
            fill="#b9d3de"
            class="stroke-ink"
            stroke-width="3"
          />
          <For each={[234, 248, 262]}>
            {(x, index) => (
              <circle
                class="hige-pour stroke-ink motion-reduce:animate-none"
                style={{ 'animation-delay': `${index() * 0.3}s` }}
                cx={x}
                cy="282"
                r="4.5"
                fill={POURED[scene.seasoning]}
              />
            )}
          </For>
          <g transform="translate(250 234) scale(2.6) rotate(12)">
            <SeasoningJar name={scene.seasoning} />
          </g>
        </>
      )
    case 'finished':
      return (
        <>
          <Teacher frame={EAT} />
          <Counter />
          <ellipse cx="248" cy="388" rx="80" ry="22" fill="#fff" class="stroke-ink" stroke-width="3" />
          <g transform="translate(248 348) scale(2.4)">
            <IngredientArt name={broadcast.ingredient} />
          </g>
          <For each={[212, 248, 284]}>
            {(x, index) => (
              <path
                class="hige-steam motion-reduce:animate-none"
                style={{ 'animation-delay': `${index() * 0.4}s` }}
                d={`M${x} 292q-7 -9 0 -18t0 -18`}
                stroke="#8a7a6a"
                stroke-width="3"
                fill="none"
              />
            )}
          </For>
        </>
      )
    case 'letter':
      return (
        <>
          <Counter />
          <g class="hige-pop motion-reduce:animate-none">
            <g transform="rotate(-2 170 260)">
              <rect x="24" y="150" width="292" height="196" class="fill-surface stroke-ink" stroke-width="3" />
              <rect x="266" y="162" width="36" height="42" class="fill-accent stroke-ink" stroke-width="2" />
              <For each={broadcast.letter}>
                {(line, index) => (
                  <Text x={170} y={260 + index() * 36} size={broadcast.letter.join('').length > 24 ? 18 : 20}>
                    {line}
                  </Text>
                )}
              </For>
            </g>
          </g>
        </>
      )
    case 'closing':
      return (
        <>
          <Teacher frame={IDLE_B} />
          <Counter />
          <g class="hige-pop motion-reduce:animate-none">
            <rect
              x="182"
              y="196"
              width="146"
              height={broadcast.closing.length * 30 + 24}
              rx="14"
              class="fill-surface stroke-ink"
              stroke-width="2.5"
            />
            <For each={broadcast.closing}>
              {(line, index) => (
                <Text x={255} y={233 + index() * 30} size={18}>
                  {line}
                </Text>
              )}
            </For>
          </g>
        </>
      )
  }
}

function Text(props: { x: number; y: number; size: number; children: JSX.Element }) {
  return (
    <text x={props.x} y={props.y} font-size={String(props.size)} text-anchor="middle" class="fill-ink">
      {props.children}
    </text>
  )
}

function Teacher(props: { frame: number; x?: number; y?: number; size?: number }) {
  return (
    <image
      href={frameSrc('cook', props.frame)}
      x={props.x ?? 2}
      y={props.y ?? 196}
      width={props.size ?? 186}
      height={props.size ?? 186}
    />
  )
}

function Header(props: { broadcast: Broadcast }) {
  const rerun = () => props.broadcast.rerun
  return (
    <g font-size="15">
      <rect
        x="16"
        y="16"
        width={rerun() ? 62 : 28}
        height="25"
        rx="6"
        class={['stroke-ink', rerun() ? 'fill-[#6b5a4c]' : 'fill-accent']}
        stroke-width="2"
      />
      <text x={rerun() ? 47 : 30} y="34" font-size="14" text-anchor="middle" class="fill-surface">
        {rerun() ? '再放送' : '生'}
      </text>
      <text x={rerun() ? 88 : 54} y="34" class="fill-ink">
        {PROGRAM_NAME}
      </text>
      <text x="324" y="34" text-anchor="end" class="fill-ink">
        第{props.broadcast.episode}回
      </text>
    </g>
  )
}

function Caption(props: { tab: string; text: string }) {
  const tabWidth = () => props.tab.length * 13 + 20
  const size = () => (props.text.length > 9 ? 20 : 25)
  const width = () => Math.max(120, props.text.length * size() * 1.02 + 34)
  return (
    <g class="hige-pop motion-reduce:animate-none" data-caption>
      <rect
        x="30"
        y="462"
        width={tabWidth()}
        height="24"
        rx="6"
        class="fill-highlight stroke-ink"
        stroke-width="2"
      />
      <Text x={30 + tabWidth() / 2} y={479} size={13}>
        {props.tab}
      </Text>
      <rect
        x="20"
        y="484"
        width={width()}
        height="48"
        rx="10"
        class="fill-surface stroke-ink"
        stroke-width="2.5"
      />
      <Text x={20 + width() / 2} y={508 + size() * 0.36} size={size()}>
        {props.text}
      </Text>
    </g>
  )
}

function Wall() {
  return (
    <>
      <defs>
        <pattern id="tiles" width="26" height="26" patternUnits="userSpaceOnUse">
          <path d="M0 1H26M1 0V26" class="stroke-grout" stroke-width="2" />
        </pattern>
      </defs>
      <rect x="-208" y="-208" width="756" height="1000" class="fill-wall" />
      <rect x="-208" y="-208" width="756" height="1000" fill="url(#tiles)" />
    </>
  )
}

function Utensils() {
  return (
    <g
      transform="translate(0 52)"
      fill="none"
      class="stroke-ink"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M14 10H326" stroke-width="3.5" />
      <path d="M50 10V42" />
      <path d="M40 42q10 14 20 0z" class="fill-surface" />
      <path d="M92 10V30" />
      <path d="M92 30q-9 12 0 26q9 -14 0 -26zV56" class="fill-surface" />
      <path d="M262 10V20" />
      <circle cx="262" cy="38" r="17" fill="#4a3a2e" />
      <path d="M300 10V38" />
      <path d="M294 38h12l-2 14h-8z" class="fill-highlight" />
    </g>
  )
}

const PLANKS = Array.from({ length: 15 }, (_, i) => -120 + i * 40)

function Counter() {
  return (
    <>
      <rect x="-200" y="376" width="740" height="500" class="fill-counter" />
      <For each={PLANKS}>
        {(x) => <path d={`M${x} 376V900`} stroke="#5a2d0f" opacity="0.25" stroke-width="2" />}
      </For>
      <path d="M-200 376H540" class="stroke-ink" stroke-width="3" />
    </>
  )
}
