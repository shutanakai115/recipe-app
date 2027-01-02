export type Caption = { tab: string; lines: readonly string[] }
export type Subtitle = { from: number; to: number; text: string }
export type SceneKind = 'opening' | 'cooking' | 'static' | 'finished' | 'letter' | 'closing'
export type Scene = {
  kind: SceneKind
  frames: number
  caption: Caption | null
  subtitles: readonly Subtitle[]
}

export type Broadcast = {
  episode: number
  rerun: boolean
  scenes: readonly Scene[]
}

export type Viewing = { dial: number; at: number }
export type Step = 1 | -1
export type Touch = { kind: 'channel'; by: Step } | { kind: 'scene'; by: Step } | { kind: 'rest' }

export const PROGRAM_NAME = 'ハロー！ひげキッチン'
export const CHANNEL_COUNT = 8
export const FPS = 24
export const TITLE_SECONDS = 2
export const HOLD_MS = 400
export const SWITCHED_ON: Viewing = { dial: 0, at: 0 }

const HELLO = 'みなさん、こんにちは。'

const says = (from: number, to: number, text: string): Subtitle => ({ from, to, text })

const opening = (ingredient: string, ...subtitles: Subtitle[]): Scene => ({
  kind: 'opening',
  frames: 120,
  caption: { tab: '今日の材料', lines: [ingredient] },
  subtitles,
})

const cooking = (frames: number, step: string, ...subtitles: Subtitle[]): Scene => ({
  kind: 'cooking',
  frames,
  caption: { tab: '作り方', lines: [step] },
  subtitles,
})

const finished = (frames: number, dish: string, ...subtitles: Subtitle[]): Scene => ({
  kind: 'finished',
  frames,
  caption: { tab: 'できあがり', lines: [dish] },
  subtitles,
})

const letter = (...lines: string[]): Scene => ({
  kind: 'letter',
  frames: 108,
  caption: { tab: '番組へのおたより', lines },
  subtitles: [],
})

const closing = (frames: number, ...lines: string[]): Scene => ({
  kind: 'closing',
  frames,
  caption: { tab: '先生のひとこと', lines },
  subtitles: [],
})

const STATIC: Scene = { kind: 'static', frames: 72, caption: null, subtitles: [] }

const BROADCASTS = new Map<number, Broadcast>([
  [
    1,
    {
      episode: 58,
      rerun: false,
      scenes: [
        opening('牛', says(0.1, 1.25, HELLO), says(1.3, 3.95, '今日は、こーんなに山盛り！'), says(4, 4.95, 'おっとっと！')),
        cooking(110, '砂糖を入れる', says(0.1, 2.3, 'まずは、砂糖を入れます。')),
        STATIC,
        cooking(108, 'よくまぜる', says(0.6, 3.6, 'よーく、まぜます。')),
        finished(110, '牛の煮物', says(0.4, 4.3, 'はい、できあがり。すばらしい！')),
        letter('先週のキーワードは「竹」。', 'すぐわかりました！'),
        closing(135, '今日のキーワードも、', 'わかったかな？'),
      ],
    },
  ],
  [
    3,
    {
      episode: 56,
      rerun: true,
      scenes: [
        opening(
          '雲丹',
          says(0.1, 1.2, HELLO),
          says(1.25, 2.75, '今日は、雲丹です！'),
          says(2.8, 3.85, 'きれいでしょう？'),
          says(3.88, 4.95, 'いたっ！'),
        ),
        cooking(103, '塩を入れる', says(0.3, 3.6, '塩を入れます！')),
        cooking(110, '酢を入れる', says(0.3, 3.8, '酢を入れます！')),
        finished(115, '雲丹の酢の物', says(0.2, 2.3, 'はい、できあがり。'), says(2.35, 4.75, '海のように新鮮！')),
        letter('先週のキーワード「熊」、', '娘と当てました。'),
        closing(115, '今日のキーワードも、', 'わかったかな？'),
      ],
    },
  ],
  [
    5,
    {
      episode: 57,
      rerun: true,
      scenes: [
        opening(
          '蛸',
          says(0.1, 1.1, HELLO),
          says(1.15, 2.9, '今日は、蛸です！'),
          says(2.95, 4.95, 'すっかり、なつかれちゃって…'),
        ),
        cooking(103, '砂糖を入れる', says(0.1, 2.4, '砂糖を入れます！')),
        cooking(110, 'しょうゆを入れる', says(0.4, 2.8, 'しょうゆを入れます！')),
        finished(115, '蛸の甘辛煮', says(0.2, 2.7, 'はい、できあがり。'), says(2.8, 4.75, 'とってもおいしい！')),
        letter('先週の「犬」は、', 'むずかしかったです。'),
        closing(115, '今日のキーワードも、', 'わかったかな？'),
      ],
    },
  ],
  [
    8,
    {
      episode: 55,
      rerun: true,
      scenes: [
        opening(
          '鴨',
          says(0.2, 1.45, HELLO),
          says(1.5, 2.6, 'そして、今日は…'),
          says(2.65, 3.6, 'ジャジャーン！'),
          says(3.62, 4.95, 'みごとな鴨です！'),
        ),
        cooking(110, '酢を入れる', says(0.3, 3.8, '酢を入れます！')),
        cooking(103, '砂糖を入れる', says(0.1, 2.4, '砂糖を入れます！')),
        finished(115, '鴨の甘酢', says(0.2, 2.75, 'はい、できあがり。'), says(2.8, 4.75, '文句なしの、できばえ！')),
        letter('キーワードのコーナー、', '今日からですね。楽しみです！'),
        closing(120, '今日のキーワードは、', 'わかったかな？'),
      ],
    },
  ],
])

const wrap = (n: number, count: number) => ((n % count) + count) % count

export const broadcasts = (): readonly Broadcast[] => [...BROADCASTS.values()]

export const channelOf = (viewing: Viewing) => wrap(viewing.dial, CHANNEL_COUNT) + 1

export const broadcastOf = (viewing: Viewing): Broadcast | null => BROADCASTS.get(channelOf(viewing)) ?? null

const firstFrameOf = (broadcast: Broadcast, index: number) =>
  broadcast.scenes.slice(0, index).reduce((sum, scene) => sum + scene.frames, 0)

function indexAt(broadcast: Broadcast, at: number): number {
  const frame = Math.floor(at * FPS)
  return broadcast.scenes.findLastIndex((_, index) => firstFrameOf(broadcast, index) <= frame)
}

export type Shown = { index: number; scene: Scene; title: boolean; caption: Caption | null; subtitle: string | null }

export function shownOn(viewing: Viewing): Shown | null {
  const broadcast = broadcastOf(viewing)
  if (!broadcast) return null
  const index = indexAt(broadcast, viewing.at)
  const scene = broadcast.scenes[index]!
  const into = viewing.at - firstFrameOf(broadcast, index) / FPS
  const title = scene.kind === 'opening' && into < TITLE_SECONDS
  return {
    index,
    scene,
    title,
    caption: title ? null : scene.caption,
    subtitle: scene.subtitles.find(({ from, to }) => from <= into && into < to)?.text ?? null,
  }
}

export const turnChannel = (viewing: Viewing, by: Step): Viewing => ({ dial: viewing.dial + by, at: 0 })

export const playedTo = (viewing: Viewing, at: number): Viewing => ({ ...viewing, at })

const MID_FRAME = 0.5

export function stepScene(viewing: Viewing, by: Step): Viewing {
  const broadcast = broadcastOf(viewing)
  if (!broadcast) return viewing
  const next = wrap(indexAt(broadcast, viewing.at) + by, broadcast.scenes.length)
  return { ...viewing, at: (firstFrameOf(broadcast, next) + MID_FRAME) / FPS }
}

const NOTCH = 34
const FIRST_NOTCH = -119

export const knobAngle = (viewing: Viewing) =>
  Math.floor(viewing.dial / CHANNEL_COUNT) * 360 + (channelOf(viewing) - 1) * NOTCH + FIRST_NOTCH

const SWIPE_AT = 40

export type Press = { from: number; to: number; heldMs: number }

export function readTouch({ from, to, heldMs }: Press, screen: { left: number; width: number }): Touch {
  if (heldMs >= HOLD_MS) return { kind: 'rest' }
  const moved = to - from
  if (moved < -SWIPE_AT) return { kind: 'channel', by: 1 }
  if (moved > SWIPE_AT) return { kind: 'channel', by: -1 }
  return { kind: 'scene', by: to > screen.left + screen.width / 2 ? 1 : -1 }
}
