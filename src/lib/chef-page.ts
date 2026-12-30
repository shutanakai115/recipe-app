import { type FormId, type Outcome, type Stage, type Temper } from './chef'
import { type ChefLife, favoriteDish } from './chef-scenes'

export type ChefCooked = { chefId: string; dishId: string; on: string; at: number; outcome: Outcome }
export type PathStep = { stage: Stage; form: FormId; temper: Temper | null; since: string }

export type ChefPage = {
  chefId: string
  generation: number
  name: string
  form: FormId
  stage: Stage
  temper: Temper | null
  bornOn: string
  leftOn: string | null
  cookDays: number
  favorite: { dishId: string; times: number } | null
  outcomes: Record<Outcome, number>
  path: PathStep[]
}

function pageOf(chef: ChefLife, generation: number, cooked: readonly ChefCooked[]): ChefPage {
  const path: PathStep[] = [{ stage: 'baby', form: 'baby', temper: null, since: chef.bornOn },
    ...chef.forms.map(({ stage, form, temper, since }) => ({ stage, form, temper, since })),
  ]
  const now = path.at(-1)!
  const outcomes = { burnt: 0, plain: 0, great: 0 }
  for (const { outcome } of cooked) outcomes[outcome]++
  return {
    chefId: chef.id,
    generation,
    name: chef.name,
    form: now.form,
    stage: now.stage,
    temper: now.temper,
    bornOn: chef.bornOn,
    leftOn: chef.leftOn,
    cookDays: new Set(cooked.map((c) => c.on)).size,
    favorite: favoriteDish(cooked),
    outcomes,
    path,
  }
}

export function chefPages(chefs: readonly ChefLife[], cooked: readonly ChefCooked[]): ChefPage[] {
  const pages = chefs.map((chef, i) =>
    pageOf(
      chef,
      i + 1,
      cooked.filter((c) => c.chefId === chef.id),
    ),
  )
  return [...pages.filter((p) => p.leftOn === null), ...pages.filter((p) => p.leftOn !== null).reverse()]
}

export const openingPage = (pages: readonly Pick<ChefPage, 'chefId'>[], chefId: string | null) =>
  Math.max(
    0,
    pages.findIndex((p) => p.chefId === chefId),
  )

export const STAGE_NAME: Record<Stage, string> = {
  baby: '赤ちゃん',
  toddler: 'よちよち',
  apprentice: '見習い',
  cook: '一人前',
  head: '料理長',
}

export const TEMPER_NAME: Record<Temper, string> = {
  nightOwl: '夜ふかし',
  earlyBird: '早起き',
  curious: '好奇心おう盛',
  craftsman: '職人かたぎ',
  easygoing: '気にしない',
  competitive: '負けずぎらい',
  lively: 'にぎやか',
  glutton: '食いしんぼう',
  lazy: 'めんどくさがり',
  mellow: 'のんびり屋',
}

const FORM_NAME: Record<FormId, readonly [name: string, line: string]> = {
  baby: ['赤ちゃん', 'ひげだけは、もう一人前'],
  'toddler-lively': ['鍋かぶりのよちよち', '鍋をかぶって、台所を走りまわる'],
  'toddler-calm': ['ふわ帽のよちよち', 'へらを握って、できあがりをじっと待つ'],
  'apprentice-night': ['ナイトキャップの見習い', '夜になると、目がさえてくる'],
  'apprentice-adventure': ['地図持ちの見習い', '知らない料理の地図を広げている'],
  'apprentice-devoted': ['包丁を抱えた見習い', '包丁を握ると、黙りこむ'],
  'apprentice-together': ['にぎやか見習い', '人が集まると、張りきる'],
  'cook-night-lively': ['ネオン屋台の親父', '夜の屋台に、明かりを灯す'],
  'cook-night-calm': ['月見の板前', '月を見ながら、湯気を待つ'],
  'cook-adventure-lively': ['スパイス探検隊長', 'ベルトの瓶で、どこでも味をつける'],
  'cook-adventure-calm': ['旅かばんの料理人', '旅先の味を、かばんに詰めてくる'],
  'cook-devoted-lively': ['鉢巻の研ぎ師', '腕っぷしで、包丁を研ぎあげる'],
  'cook-devoted-calm': ['瓶底めがねの親方', '黙って、手もとだけを見ている'],
  'cook-together-lively': ['大皿の兄貴', '大皿で、みんなの分をよそう'],
  'cook-together-calm': ['取り分け名人', 'だれの皿にも、同じだけ取り分ける'],
  'head-night-lively': ['屋台の大親父', '屋台とひとつになった、夜の主'],
  'head-night-calm': ['満月の板長', '満月の夜は、湯気まで金色になる'],
  'head-adventure-lively': ['スパイス大隊長', '羽根飾りの帽子で、隊の先頭を歩く'],
  'head-adventure-calm': ['世界まわりの料理人', 'かばんのシールは、行った国の数'],
  'head-devoted-lively': ['大包丁の研ぎ師範', '背中の大包丁は、だれにも研がせない'],
  'head-devoted-calm': ['三つめがねの大親方', 'めがねを重ねて、米粒の向きまで見る'],
  'head-together-lively': ['宴の大兄貴', '頭の上の大皿で、宴をはじめる'],
  'head-together-calm': ['取り分け大名人', '両手の皿で、ちょうど人数分'],
  devotee: ['一筋', '同じ料理を、何度でもおいしく'],
  nightKing: ['夜の帝王', '夜食の国をおさめている'],
  wanderer: ['放浪シェフ', '家ごと背負って、次の料理へ'],
  exploder: ['めげないシェフ', '焦がしても、すぐ次のフライパン'],
  duo: ['ふたり屋台', 'ふたりで、ひとつの屋台を回す'],
  watcher: ['見すぎているシェフ', '気づくと、こっちを見ている'],
}

export const formName = (form: FormId, dishName?: string) =>
  form === 'devotee' ? `${dishName ?? '料理'}一筋` : FORM_NAME[form][0]

export const formLine = (form: FormId) => FORM_NAME[form][1]
