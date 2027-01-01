import type { FormId, Hidden, Stage, Temper } from './chef'
import { type Sprite, spriteOf } from './chef-show'
import type { Validation } from './log-input'

export type GrownStage = Exclude<Stage, 'baby'>
export const SIGHTS = ['arrived', 'toddler', 'apprentice', 'cook', 'head', 'graduated'] as const
export type Sight = (typeof SIGHTS)[number]

export type GrownForm = { stage: GrownStage; form: FormId; temper: Temper; hidden: Hidden | null; since: string }
export type ChefLife = { id: string; name: string; bornOn: string; leftOn: string | null; forms: readonly GrownForm[] }
export type Seen = (chefId: string, sight: Sight) => boolean

export type Scene =
  | { kind: 'arrived'; chefId: string; name: string }
  | { kind: 'grew'; chefId: string; from: FormId; to: GrownForm }
  | { kind: 'graduated'; chefId: string; name: string; form: FormId }

const formNow = (chef: ChefLife): FormId => chef.forms.at(-1)?.form ?? 'baby'

function scenesOf(chef: ChefLife, seen: Seen): Scene[] {
  const met = seen(chef.id, 'arrived')
  if (chef.leftOn !== null) {
    const missed = met && !seen(chef.id, 'graduated')
    return missed ? [{ kind: 'graduated', chefId: chef.id, name: chef.name, form: formNow(chef) }] : []
  }
  const arrival: Scene[] = met ? [] : [{ kind: 'arrived', chefId: chef.id, name: chef.name }]
  const to = chef.forms.at(-1)
  if (!to || seen(chef.id, to.stage)) return arrival
  const from = chef.forms.findLast((f) => seen(chef.id, f.stage))?.form ?? 'baby'
  return [...arrival, { kind: 'grew', chefId: chef.id, from, to }]
}

export const pendingScenes = (chefs: readonly ChefLife[], seen: Seen): Scene[] =>
  chefs.map((chef) => scenesOf(chef, seen)).find((scenes) => scenes.length > 0) ?? []

export const sightOf = (scene: Scene): Sight => (scene.kind === 'grew' ? scene.to.stage : scene.kind)

export function cookingForm(scenes: readonly Scene[], now: FormId): FormId {
  for (const scene of scenes) {
    if (scene.kind === 'grew') return scene.from
    if (scene.kind === 'graduated') return scene.form
  }
  return now
}

export function residentForm([first]: readonly Scene[], now: FormId): FormId | null {
  if (!first) return now
  return first.kind === 'grew' ? first.from : null
}

export const buttonForm = (scenes: readonly Scene[], now: FormId): FormId | null =>
  scenes[0]?.kind === 'arrived' ? null : cookingForm(scenes, now)

export const FRAME_COLORS = ['sage', 'tomato', 'sky', 'rose', 'walnut'] as const
export type FrameColor = (typeof FRAME_COLORS)[number]
export const WALL_PHOTOS = 2

const hashOf = (id: string) => [...id].reduce((hash, char) => (hash * 31 + char.codePointAt(0)!) % 1_000_003, 7)

export function frameColors(ids: readonly string[]): FrameColor[] {
  const colors: FrameColor[] = []
  for (const id of ids) {
    const open = FRAME_COLORS.filter((color) => color !== colors.at(-1))
    colors.push(open[hashOf(id) % open.length]!)
  }
  return colors
}

export type WallPhoto = { chefId: string; name: string; form: FormId; color: FrameColor; slot: number }

export function wallPhotos(chefs: readonly ChefLife[]): WallPhoto[] {
  const left = chefs.filter((chef) => chef.leftOn !== null)
  const colors = frameColors(left.map((chef) => chef.id))
  return left
    .map((chef, i) => ({ chefId: chef.id, name: chef.name, form: formNow(chef), color: colors[i]!, slot: i % WALL_PHOTOS }))
    .slice(-WALL_PHOTOS)
}

export function wallFor(chefs: readonly ChefLife[], [awaited]: readonly Scene[]): WallPhoto[] {
  const cut = awaited ? chefs.findIndex((chef) => chef.id === awaited.chefId) : chefs.length
  return wallPhotos(chefs.slice(0, cut))
}

export type CookedOnce = { dishId: string; at: number }

export function favoriteDish(cooked: readonly CookedOnce[]): { dishId: string; times: number } | null {
  const tally = new Map<string, { dishId: string; times: number; last: number }>()
  for (const { dishId, at } of cooked) {
    const so = tally.get(dishId)
    tally.set(dishId, { dishId, times: (so?.times ?? 0) + 1, last: Math.max(so?.last ?? at, at) })
  }
  const [best] = [...tally.values()].sort((a, b) => b.times - a.times || b.last - a.last)
  return best ? { dishId: best.dishId, times: best.times } : null
}

export type Keepsake = { stage: Stage; sprite: Sprite; on: string }

export function keepsakes(chef: ChefLife): Keepsake[] {
  const now = spriteOf(formNow(chef))
  const forms = [{ stage: 'baby' as const, form: 'baby' as const, since: chef.bornOn }, ...chef.forms]
  return forms.map(({ stage, form, since }) => ({ stage, sprite: spriteOf(form), on: since })).filter((k) => k.sprite !== now)
}

const CHEF_NAME_MAX = 12

export function parseChefName(raw: unknown): Validation<string> {
  const name = typeof raw === 'string' ? raw.trim() : ''
  if (!name || name.length > CHEF_NAME_MAX) return { ok: false, error: `名前は1〜${CHEF_NAME_MAX}文字で入れてください` }
  return { ok: true, value: name }
}

export type SightReport = { chefId: string; sight: Sight }

export function parseSight(raw: unknown): Validation<SightReport> {
  const { chefId, sight } = Object(raw) as Partial<Record<keyof SightReport, unknown>>
  const known = SIGHTS.find((s) => s === sight)
  if (typeof chefId !== 'string' || !known) return { ok: false, error: '場面が見つかりません' }
  return { ok: true, value: { chefId, sight: known } }
}

export const GROWN_HEAD: Record<GrownStage, string> = {
  toddler: 'よちよちになった',
  apprentice: '見習いになった',
  cook: '一人前になった',
  head: '料理長になった',
}

const TEMPER_LINE: Record<Temper, string> = {
  nightOwl: '夜ふかしが好きみたい',
  earlyBird: '朝が早いみたい',
  curious: '新しい料理が好きみたい',
  craftsman: 'ひとつの料理を極めたいみたい',
  easygoing: '失敗しても気にしないみたい',
  competitive: '負けずぎらいみたい',
  lively: 'にぎやかなのが好きみたい',
  glutton: '食いしんぼうみたい',
  lazy: '楽をするのが上手みたい',
  mellow: 'のんびり屋みたい',
}

const HIDDEN_LINE: Record<Hidden, string> = {
  devotee: '同じ料理だけを、作りつづけたから',
  nightKing: '夜食だけを、作りつづけたから',
  wanderer: 'はじめての料理だけを、作りつづけたから',
  exploder: 'たくさん、失敗したから',
  duo: 'いつも、いっしょに作ったから',
  watcher: '何度も、見にきてくれたから',
}

export const grownLine = ({ temper, hidden }: Pick<GrownForm, 'temper' | 'hidden'>) =>
  hidden ? HIDDEN_LINE[hidden] : TEMPER_LINE[temper]
