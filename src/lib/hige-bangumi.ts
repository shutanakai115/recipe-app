export type Seasoning = '醤油' | '酢' | 'みそ' | '塩' | '砂糖'
export type Ingredient = '鰹' | '雲丹' | '蛸' | '鴨'

export type Broadcast = {
  episode: number
  rerun: boolean
  ingredient: Ingredient
  dish: string
  seasonings: readonly Seasoning[]
  letter: readonly [string, string]
  closing: readonly string[]
}

export type Scene =
  | { kind: 'opening' }
  | { kind: 'ingredient' }
  | { kind: 'seasoning'; seasoning: Seasoning }
  | { kind: 'finished' }
  | { kind: 'letter' }
  | { kind: 'closing' }

export type Viewing = { dial: number; scene: number }
export type Step = 1 | -1
export type Touch = { kind: 'channel'; by: Step } | { kind: 'scene'; by: Step }

export const PROGRAM_NAME = 'ひげの料理教室'
export const CHANNEL_COUNT = 8
export const SCENE_MS = 3400
export const SWITCHED_ON: Viewing = { dial: 0, scene: 0 }

const CLOSING = ['今日の', 'キーワードも、', 'わかったかな？']

const BROADCASTS = new Map<number, Broadcast>([
  [
    1,
    {
      episode: 58,
      rerun: false,
      ingredient: '鰹',
      dish: '鰹のみそ煮',
      seasonings: ['みそ', '砂糖', '醤油'],
      letter: ['先週のキーワードは「月」。', 'すぐわかりました！'],
      closing: CLOSING,
    },
  ],
  [
    3,
    {
      episode: 56,
      rerun: true,
      ingredient: '雲丹',
      dish: '雲丹の酢の物',
      seasonings: ['塩', '酢'],
      letter: ['先週のキーワード「熊」、', '娘と当てました。'],
      closing: CLOSING,
    },
  ],
  [
    5,
    {
      episode: 57,
      rerun: true,
      ingredient: '蛸',
      dish: '蛸の酢の物',
      seasonings: ['酢', '塩'],
      letter: ['先週の「犬」は、', 'むずかしかったです。'],
      closing: CLOSING,
    },
  ],
  [
    8,
    {
      episode: 55,
      rerun: true,
      ingredient: '鴨',
      dish: '鴨の甘酢',
      seasonings: ['酢', '砂糖'],
      letter: ['キーワードのコーナー、', '今日からですね。楽しみです！'],
      closing: ['今日の', 'キーワードは、', 'わかったかな？'],
    },
  ],
])

const wrap = (n: number, count: number) => ((n % count) + count) % count

export const channelOf = (viewing: Viewing) => wrap(viewing.dial, CHANNEL_COUNT) + 1

export const broadcastOf = (viewing: Viewing): Broadcast | null => BROADCASTS.get(channelOf(viewing)) ?? null

export const scenesOf = (broadcast: Broadcast): Scene[] => [
  { kind: 'opening' },
  { kind: 'ingredient' },
  ...broadcast.seasonings.map((seasoning): Scene => ({ kind: 'seasoning', seasoning })),
  { kind: 'finished' },
  { kind: 'letter' },
  { kind: 'closing' },
]

export function sceneOf(viewing: Viewing): Scene | null {
  const broadcast = broadcastOf(viewing)
  return broadcast && scenesOf(broadcast)[viewing.scene]!
}

export function caption(broadcast: Broadcast, scene: Scene): { tab: string; text: string } | null {
  switch (scene.kind) {
    case 'opening':
      return { tab: '本日の一品', text: broadcast.dish }
    case 'ingredient':
      return { tab: '今日の材料', text: broadcast.ingredient }
    case 'seasoning':
      return { tab: '作り方', text: `${scene.seasoning}を入れる` }
    case 'finished':
      return { tab: 'できあがり', text: broadcast.dish }
    case 'letter':
      return { tab: 'おたより', text: '番組へのおたより' }
    case 'closing':
      return null
  }
}

export const turnChannel = (viewing: Viewing, by: Step): Viewing => ({ dial: viewing.dial + by, scene: 0 })

export function stepScene(viewing: Viewing, by: Step): Viewing {
  const broadcast = broadcastOf(viewing)
  if (!broadcast) return viewing
  return { ...viewing, scene: wrap(viewing.scene + by, scenesOf(broadcast).length) }
}

const NOTCH = 34
const FIRST_NOTCH = -119

export const knobAngle = (viewing: Viewing) =>
  Math.floor(viewing.dial / CHANNEL_COUNT) * 360 + (channelOf(viewing) - 1) * NOTCH + FIRST_NOTCH

const SWIPE_AT = 40

export function readTouch(from: number, to: number, screen: { left: number; width: number }): Touch {
  const moved = to - from
  if (moved < -SWIPE_AT) return { kind: 'channel', by: 1 }
  if (moved > SWIPE_AT) return { kind: 'channel', by: -1 }
  return { kind: 'scene', by: to > screen.left + screen.width / 2 ? 1 : -1 }
}
