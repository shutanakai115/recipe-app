import type { JSX } from '@solidjs/web'
import { For } from 'solid-js'
import type { Ingredient, Seasoning } from '~/lib/hige-bangumi'

const LINE = '#2b1b12'

const JAR: Record<Seasoning, string> = {
  醤油: '#3b1d12',
  酢: '#dcebf0',
  みそ: '#b06a2c',
  塩: '#fdfdf8',
  砂糖: '#fdfdf8',
}

export const POURED: Record<Seasoning, string> = {
  醤油: '#3b1d12',
  酢: '#9cc7d6',
  みそ: '#a05c22',
  塩: '#fff',
  砂糖: '#fff',
}

export function SeasoningJar(props: { name: Seasoning }) {
  return (
    <g stroke={LINE}>
      <rect x="-9" y="-9" width="18" height="21" rx="3" fill={JAR[props.name]} stroke-width="2" />
      <rect x="-6" y="-13" width="12" height="4" fill="#b5763c" stroke-width="1.5" />
      <rect x="-8" y="-3" width="16" height="9" fill="#fff" stroke-width="0.8" />
      <text y="4" font-size="7" text-anchor="middle" fill={LINE} stroke="none">
        {props.name}
      </text>
    </g>
  )
}

const SPINES = [
  [-16, 2],
  [16, 2],
  [0, -15],
  [0, 17],
  [-11, -10],
  [11, -10],
  [-11, 13],
  [11, 13],
  [-15, -4],
  [15, -4],
  [-6, -14],
  [6, -14],
  [-6, 16],
  [6, 16],
  [-15, 8],
  [15, 8],
]

const DRAWINGS: Record<Ingredient, () => JSX.Element> = {
  鰹: () => (
    <>
      <path d="M-18 1Q-6 -12 10 -2L18 -10L16 1L18 11L10 4Q-6 13 -18 1Z" fill="#46688a" />
      <path d="M-14 4Q-4 10 9 4Q-4 5 -14 4Z" fill="#e9eef0" stroke="none" />
      <path d="M-6 1H8M-5 4H6" />
      <Eye x={-12} y={-1} />
    </>
  ),
  雲丹: () => (
    <>
      <For each={SPINES}>{([x, y]) => <path d={`M0 2L${x} ${y}`} />}</For>
      <circle cy="2" r="9.5" fill="#4b3a5e" />
    </>
  ),
  蛸: () => (
    <>
      <path
        d="M-9 2Q-14 -15 0 -15Q14 -15 9 2Q17 6 15 13Q9 12 7 7Q7 14 2 14L0 8L-2 14Q-7 14 -7 7Q-9 12 -15 13Q-17 6 -9 2Z"
        fill="#e0664f"
      />
      <Eye x={-4} y={-4} />
      <Eye x={4} y={-4} />
    </>
  ),
  鴨: () => (
    <>
      <path
        d="M-14 4Q-10 14 4 12Q16 10 16 -2Q8 4 0 0Q0 -4 0 -8Q0 -15 -7 -15Q-13 -14 -12 -8L-17 -5L-11 -4Q-9 0 -14 4Z"
        fill="#8c7a56"
      />
      <Eye x={-7} y={-9} />
    </>
  ),
}

export function IngredientArt(props: { name: Ingredient }) {
  return (
    <g stroke={LINE} stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
      {DRAWINGS[props.name]()}
    </g>
  )
}

function Eye(props: { x: number; y: number }) {
  return <circle cx={props.x} cy={props.y} r="1.7" fill={LINE} stroke="none" />
}
