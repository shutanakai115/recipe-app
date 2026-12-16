import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import {
  INGREDIENTS_MAX,
  INGREDIENT_NAME_MAX,
  INGREDIENT_UNIT_MAX,
  type Ingredient,
  amountLabel,
  formatAmount,
  ingredientLabel,
  ingredientToRow,
  lineKey,
  normalizeUnit,
  parseAmountText,
  parseIngredientList,
  parseIngredientText,
  readIngredients,
  roundAmount,
  rowsToIngredients,
  scaleAmount,
} from './ingredients'

const ing = (name: string, amount: number | null = null, unit: string | null = null, note?: string): Ingredient =>
  note ? { name, amount, unit, note } : { name, amount, unit }

const expectRows = (cases: [string, Ingredient[]][]) => {
  for (const [line, rows] of cases) expect(parseIngredientText(line), line).toEqual(rows)
}

describe('振る舞い(B)', () => {
  test('B-001: 1行を名前と量と単位に分ける。名前と数の間の空白は無くてもよい', () => {
    expectRows([
      ['豚バラ肉 200g', [ing('豚バラ肉', 200, 'g')]],
      ['鶏むね肉300g', [ing('鶏むね肉', 300, 'g')]],
      ['卵 2個', [ing('卵', 2, '個')]],
      ['ナス 3本', [ing('ナス', 3, '本')]],
      ['米 2合', [ing('米', 2, '合')]],
      ['豆腐 1丁', [ing('豆腐', 1, '丁')]],
      ['牛乳 1.5カップ', [ing('牛乳', 1.5, 'カップ')]],
    ])
  })

  test('B-002: 単位の無い数は、単位なしの量にする', () => {
    expectRows([['卵 2', [ing('卵', 2, null)]]])
  })

  test('B-003: 単位の書き方をそろえる(cc は ml、グラムは g、大匙は大さじ、計量カップはカップ)', () => {
    expectRows([
      ['水 200cc', [ing('水', 200, 'ml')]],
      ['豚肉 300グラム', [ing('豚肉', 300, 'g')]],
      ['醤油 大匙1', [ing('醤油', 1, '大さじ')]],
      ['水 計量カップ1', [ing('水', 1, 'カップ')]],
    ])
  })

  test('B-004: 大さじ・小さじ・カップは数の前に書き、うしろの「杯」は読み飛ばす', () => {
    expectRows([
      ['醤油 大さじ2', [ing('醤油', 2, '大さじ')]],
      ['醤油大さじ2', [ing('醤油', 2, '大さじ')]],
      ['だしの素 小さじ1/2', [ing('だしの素', 0.5, '小さじ')]],
      ['サラダ油 大さじ1杯', [ing('サラダ油', 1, '大さじ')]],
      ['水 カップ1', [ing('水', 1, 'カップ')]],
    ])
  })

  test('B-005: 分数と「1と1/2」の帯分数を読む', () => {
    expectRows([
      ['キャベツ 1/4個', [ing('キャベツ', 0.25, '個')]],
      ['甜麺醤 大さじ1と1/2', [ing('甜麺醤', 1.5, '大さじ')]],
      ['水 1と1/2カップ', [ing('水', 1.5, 'カップ')]],
    ])
  })

  test('B-006: 全角の数字・空白・斜線も読む', () => {
    expectRows([
      ['ピーマン２個', [ing('ピーマン', 2, '個')]],
      ['しょうゆ　大さじ１', [ing('しょうゆ', 1, '大さじ')]],
      ['にんじん １／３本', [ing('にんじん', 1 / 3, '本')]],
    ])
  })

  test('B-007: 「2〜3個」のような幅のある量は、多いほうにする', () => {
    expectRows([
      ['卵 2〜3個', [ing('卵', 3, '個')]],
      ['じゃがいも 2～3個', [ing('じゃがいも', 3, '個')]],
      ['卵 2 〜 3個', [ing('卵', 3, '個')]],
    ])
  })

  test('B-008: 「少々」「適量」「お好みで」は数の無い量にする', () => {
    expectRows([
      ['塩 少々', [ing('塩', null, '少々')]],
      ['塩こしょう少々', [ing('塩こしょう', null, '少々')]],
      ['サラダ油 適量', [ing('サラダ油', null, '適量')]],
      ['ごま 適宜', [ing('ごま', null, '適宜')]],
      ['砂糖 少量', [ing('砂糖', null, '少量')]],
      ['酢 少し', [ing('酢', null, '少し')]],
      ['七味 お好みで', [ing('七味', null, 'お好みで')]],
      ['七味 好みで', [ing('七味', null, 'お好みで')]],
    ])
  })

  test('B-009: 「ひとかけ」「半玉」「半分」は数にする', () => {
    expectRows([
      ['しょうが ひとかけ', [ing('しょうが', 1, 'かけ')]],
      ['しょうが ひとかけら', [ing('しょうが', 1, 'かけ')]],
      ['塩 ひとつまみ', [ing('塩', 1, 'つまみ')]],
      ['かつお節 ひとつかみ', [ing('かつお節', 1, 'つかみ')]],
      ['鮭 ひと切れ', [ing('鮭', 1, '切れ')]],
      ['にんにく 1片', [ing('にんにく', 1, '片')]],
      ['キャベツ 半玉', [ing('キャベツ', 0.5, '玉')]],
      ['玉ねぎ 半分', [ing('玉ねぎ', 0.5, null)]],
    ])
  })

  test('B-010: 量のうしろの「程度」「分」は読み飛ばす', () => {
    expectRows([
      ['牛乳 200ml程度', [ing('牛乳', 200, 'ml')]],
      ['レモン汁 1/2個分', [ing('レモン汁', 0.5, '個')]],
    ])
  })

  test('B-011: 行の頭の印(☆・など)と、名前と量の間の「…」「:」は外す', () => {
    expectRows([
      ['☆みりん 大さじ1', [ing('みりん', 1, '大さじ')]],
      ['☆☆みりん 大さじ1', [ing('みりん', 1, '大さじ')]],
      ['・豆腐…1丁', [ing('豆腐', 1, '丁')]],
      ['砂糖：小さじ1', [ing('砂糖', 1, '小さじ')]],
    ])
  })

  test('B-012: かっこの中は書き添えにする。名前のあとに量が無ければ、かっこの中の量を使う', () => {
    expectRows([
      ['玉ねぎ 1/2個（みじん切り）', [ing('玉ねぎ', 0.5, '個', 'みじん切り')]],
      ['玉ねぎ 1/2個( みじん切り )', [ing('玉ねぎ', 0.5, '個', 'みじん切り')]],
      ['鶏もも肉 1枚(300g)', [ing('鶏もも肉', 1, '枚', '300g')]],
      ['豚ひき肉(200g)', [ing('豚ひき肉', 200, 'g')]],
      ['豚ひき肉(合いびき)(200g)', [ing('豚ひき肉', 200, 'g', '合いびき')]],
      ['卵 2個()', [ing('卵', 2, '個')]],
      ['卵 2個( )', [ing('卵', 2, '個')]],
    ])
  })

  test('B-013: 「大」「中」「小」のあとに単位つきの数があれば、大きさは書き添えにする', () => {
    expectRows([
      ['玉ねぎ 小1個', [ing('玉ねぎ', 1, '個', '小')]],
      ['じゃがいも 中3個', [ing('じゃがいも', 3, '個', '中')]],
    ])
  })

  test('B-014: 量の読めない行は、行をそのまま名前にする。空白が続けば1つにする', () => {
    expectRows([
      ['鶏むね肉', [ing('鶏むね肉')]],
      ['【合わせ調味料】', [ing('【合わせ調味料】')]],
      ['半熟卵', [ing('半熟卵')]],
      ['大根　 なるべく太いもの', [ing('大根 なるべく太いもの')]],
      ['大根(太め) なるべく', [ing('大根 なるべく', null, null, '太め')]],
      ['200g', [ing('200g')]],
      ['大さじ2', [ing('大さじ2')]],
      ['(下ごしらえ用)', [ing('(下ごしらえ用)')]],
      ['☆', [ing('☆')]],
      ['…', [ing('...')]],
    ])
  })

  test('B-015: 何行かを貼ると行ごとに分け、空の行は材料にしない', () => {
    expect(parseIngredientText('豚バラ肉 200g\n\nキャベツ 1/4個\r\n塩 少々')).toEqual([
      ing('豚バラ肉', 200, 'g'),
      ing('キャベツ', 0.25, '個'),
      ing('塩', null, '少々'),
    ])
    expect(parseIngredientText('   ')).toEqual([])
  })

  test('B-016: 「大」「中」「小」のすぐあとに単位の無い数があれば、その大きさのものの個数にする(大さじ・小さじはさじのまま)', () => {
    expectRows([
      ['玉ねぎ 大1/2', [ing('玉ねぎ', 0.5, '個', '大')]],
      ['玉ねぎ 大1', [ing('玉ねぎ', 1, '個', '大')]],
      ['卵 小２', [ing('卵', 2, '個', '小')]],
      ['薄力粉 大2', [ing('薄力粉', 2, '個', '大')]],
      ['玉ねぎ 大さじ1/2', [ing('玉ねぎ', 0.5, '大さじ')]],
      ['砂糖 小さじ1', [ing('砂糖', 1, '小さじ')]],
      ['玉ねぎ 中', [ing('玉ねぎ 中')]],
    ])
  })

  test('B-017: 「1個と1/2」のように単位のあとに「と」で続く分数も、量に足す', () => {
    expectRows([
      ['玉ねぎ 1個と1/2（くし切り）', [ing('玉ねぎ', 1.5, '個', 'くし切り')]],
      ['大根 1本と1/4', [ing('大根', 1.25, '本')]],
      ['砂糖 大さじ3と1/2', [ing('砂糖', 3.5, '大さじ')]],
    ])
  })

  test('B-018: 「コ」「ヶ」「ケ」「こ」は「個」にする', () => {
    expectRows([
      ['じゃがいも 4コ', [ing('じゃがいも', 4, '個')]],
      ['卵 2ヶ', [ing('卵', 2, '個')]],
      ['卵 2ケ', [ing('卵', 2, '個')]],
      ['卵 2こ', [ing('卵', 2, '個')]],
      ['卵 ２ｺ', [ing('卵', 2, '個')]],
    ])
  })

  test('B-019: 「各」のついた量は、その前に「・」「、」で並べた名前のそれぞれの量にする', () => {
    expectRows([
      ['しょうゆ・みりん 各大さじ2', [ing('しょうゆ', 2, '大さじ'), ing('みりん', 2, '大さじ')]],
      ['塩、 こしょう 各少々', [ing('塩', null, '少々'), ing('こしょう', null, '少々')]],
      ['しょうゆ各大さじ1', [ing('しょうゆ', 1, '大さじ')]],
      ['ハーブ各種 適量', [ing('ハーブ各種', null, '適量')]],
    ])
  })

  test('B-020: 見出しのあとのかっこに「、」で材料と量を並べたら、材料ごとの行にして見出しを書き添えにする。「各」はそのかっこの中の前の名前にかかる', () => {
    expectRows([
      [
        '煮汁（酒、みりん、しょうゆ各大さじ２、水１カップ）',
        [
          ing('酒', 2, '大さじ', '煮汁'),
          ing('みりん', 2, '大さじ', '煮汁'),
          ing('しょうゆ', 2, '大さじ', '煮汁'),
          ing('水', 1, 'カップ', '煮汁'),
        ],
      ],
      ['A(砂糖・酢各大さじ1、塩少々)', [ing('砂糖', 1, '大さじ', 'A'), ing('酢', 1, '大さじ', 'A'), ing('塩', null, '少々', 'A')]],
    ])
  })

  test('B-021: 「、」で区切っていないかっこや、量も「各」も無い名前が残るかっこは、材料を並べたものとみなさない', () => {
    expectRows([
      ['玉ねぎ（みじん切り、水にさらす）', [ing('玉ねぎ', null, null, 'みじん切り、水にさらす')]],
      ['鶏もも肉 1枚(300g、皮なし)', [ing('鶏もも肉', 1, '枚', '300g、皮なし')]],
      ['えび(殻付き8尾)', [ing('えび', 8, '尾')]],
      ['煮汁（酒、水1カップ）', [ing('煮汁', 1, 'カップ')]],
    ])
  })

  test('B-022: 0 の量と、単位の無い「半」は量として読まず、行をそのまま名前にする(「大半」も名前のまま)', () => {
    expectRows([
      ['卵 0個', [ing('卵 0個')]],
      ['塩 大さじ0', [ing('塩 大さじ0')]],
      ['キャベツ 半', [ing('キャベツ 半')]],
      ['玉ねぎ 大半', [ing('玉ねぎ 大半')]],
    ])
  })

  test('B-023: 量の欄は分数・帯分数・全角を読み、空白が続いてもよい。空なら量なしにする', () => {
    expect(parseAmountText('1/2')).toEqual({ ok: true, value: 0.5 })
    expect(parseAmountText('1と1/2')).toEqual({ ok: true, value: 1.5 })
    expect(parseAmountText('1  1/2')).toEqual({ ok: true, value: 1.5 })
    expect(parseAmountText('２')).toEqual({ ok: true, value: 2 })
    expect(parseAmountText(' ')).toEqual({ ok: true, value: null })
  })

  test('B-024: 量の欄に読めないもの(数でない文字・0・1e3 のような書き方)を書いたら、書いたものを示して通さない', () => {
    expect(parseAmountText(' たくさん ')).toEqual({ ok: false, error: '量「たくさん」が読めません' })
    expect(parseAmountText('0').ok).toBe(false)
    expect(parseAmountText('1/0').ok).toBe(false)
    expect(parseAmountText('1〜2本').ok).toBe(false)
    expect(parseAmountText('1e3').ok).toBe(false)
    expect(parseAmountText('.5').ok).toBe(false)
  })

  test('B-025: よく使う分数(1/4・1/3・1/2・2/3・3/4)は分数で見せ、それ以外は小数で見せる', () => {
    expect(formatAmount(0.25)).toBe('1/4')
    expect(formatAmount(1 / 3)).toBe('1/3')
    expect(formatAmount(0.5)).toBe('1/2')
    expect(formatAmount(2 / 3)).toBe('2/3')
    expect(formatAmount(0.75)).toBe('3/4')
    expect(formatAmount(1.25)).toBe('1と1/4')
    expect(formatAmount(1.5)).toBe('1と1/2')
    expect(formatAmount(2)).toBe('2')
    expect(formatAmount(1.2)).toBe('1.2')
    expect(formatAmount(2.9999999)).toBe('3')
  })

  test('B-026: 大さじ・小さじは単位を前に、ほかは後ろに置く。量の無い材料は名前だけ見せる', () => {
    expect(amountLabel(2, '大さじ')).toBe('大さじ2')
    expect(amountLabel(1, '小さじ')).toBe('小さじ1')
    expect(amountLabel(200, 'g')).toBe('200g')
    expect(amountLabel(null, '少々')).toBe('少々')
    expect(amountLabel(2, null)).toBe('2')
    expect(amountLabel(null, null)).toBe('')
    expect(ingredientLabel(ing('玉ねぎ', 0.5, '個', 'みじん切り'))).toBe('玉ねぎ 1/2個(みじん切り)')
    expect(ingredientLabel(ing('鶏むね肉'))).toBe('鶏むね肉')
  })

  test('B-027: 予定の人数 / 料理の人数 の倍にする。料理の人数が0なら1人分とみなす', () => {
    expect(scaleAmount(200, 3, 2)).toBe(300)
    expect(scaleAmount(1, 1, 4)).toBe(0.25)
    expect(scaleAmount(2, 3, 0)).toBe(6)
    expect(scaleAmount(null, 3, 2)).toBeNull()
  })

  test('B-028: g・ml・mg・cm は整数、kg・L は 0.1、大さじ・カップは 1/2、ほかは 1/4 刻みにし、0 にはしない', () => {
    expect(roundAmount(133.33, 'g')).toBe(133)
    expect(roundAmount(0.2, 'g')).toBe(1)
    expect(roundAmount(250.6, 'ml')).toBe(251)
    expect(roundAmount(2.4, 'mg')).toBe(2)
    expect(roundAmount(2.6, 'cm')).toBe(3)
    expect(roundAmount(1.25, 'kg')).toBe(1.3)
    expect(roundAmount(1.44, 'L')).toBe(1.4)
    expect(roundAmount(1.3333, '大さじ')).toBe(1.5)
    expect(roundAmount(0.1, '大さじ')).toBe(0.5)
    expect(roundAmount(0.75, 'カップ')).toBe(1)
    expect(roundAmount(0.3333, '個')).toBe(0.25)
    expect(roundAmount(1.4, '本')).toBe(1.5)
  })

  test('B-029: 名前・単位・量のあるなしがすべて同じ材料だけを、買い物の同じ行にまとめる', () => {
    const key = lineKey('卵', '個', true)
    expect(lineKey('卵', '個', true)).toBe(key)
    expect(lineKey('卵', 'パック', true)).not.toBe(key)
    expect(lineKey('卵', null, true)).not.toBe(key)
    expect(lineKey('卵', '個', false)).not.toBe(key)
    expect(lineKey('うずら卵', '個', true)).not.toBe(key)
  })

  test('B-030: 単位の欄は、英字だけの単位を小文字にそろえ(L は大文字)、前後の空白を除く。「大」「小」は大さじ・小さじ', () => {
    expect(normalizeUnit(' ML ')).toBe('ml')
    expect(normalizeUnit('KG')).toBe('kg')
    expect(normalizeUnit('l')).toBe('L')
    expect(normalizeUnit('Lサイズ')).toBe('Lサイズ')
    expect(normalizeUnit('サイズL')).toBe('サイズL')
    expect(normalizeUnit('大')).toBe('大さじ')
    expect(normalizeUnit('小')).toBe('小さじ')
    expect(normalizeUnit(' ')).toBeNull()
    expect(normalizeUnit(null)).toBeNull()
  })

  test('B-031: 前の版の文字で保存した材料は1行ずつ同じ決まりで分け、分けられない行は名前だけで残す', () => {
    const legacy = JSON.stringify(['豚バラ肉 200g', '【合わせ調味料】', 'しょうゆ・みりん 各大さじ1', '鶏むね肉'])
    expect(readIngredients(legacy)).toEqual([
      ing('豚バラ肉', 200, 'g'),
      ing('【合わせ調味料】'),
      ing('しょうゆ', 1, '大さじ'),
      ing('みりん', 1, '大さじ'),
      ing('鶏むね肉'),
    ])
  })

  test('B-032: 分けた形で保存した材料はそのまま読み、0以下・無限・数でない量は量なしに、文字でない単位は単位なしにする。壊れた値は捨てる', () => {
    const json = JSON.stringify([
      { name: '卵', amount: 2, unit: '個', note: ' 溶いておく ' },
      { name: '', amount: 1, unit: null },
      { amount: 1 },
      null,
      5,
      { name: '塩', amount: -1, unit: '少々' },
      { name: '砂糖', amount: 0, unit: 'g' },
      { name: '水', amount: '200', unit: 3 },
    ])
    expect(readIngredients(json)).toEqual([
      ing('卵', 2, '個', '溶いておく'),
      ing('塩', null, '少々'),
      ing('砂糖', null, 'g'),
      ing('水'),
    ])
    expect(readIngredients('[{"name":"卵","amount":1e999}]')).toEqual([ing('卵')])
    expect(readIngredients('{"name":"卵"}')).toEqual([])
    expect(readIngredients('not json')).toEqual([])
  })

  test('B-033: 分けた材料を入力欄に出し、そのまま戻すと同じ材料になる', () => {
    const list = [ing('玉ねぎ', 0.5, '個', 'みじん切り'), ing('塩', null, '少々'), ing('甜麺醤', 1.5, '大さじ')]
    const rows = list.map(ingredientToRow)
    expect(rows[0]).toEqual({ name: '玉ねぎ(みじん切り)', amount: '1/2', unit: '個' })
    expect(rows[1]).toEqual({ name: '塩', amount: '', unit: '少々' })
    expect(rows[2]).toEqual({ name: '甜麺醤', amount: '1と1/2', unit: '大さじ' })
    expect(rowsToIngredients(rows)).toEqual({ ok: true, value: list })
  })

  test('B-034: 入力欄で名前の空の行は捨て、量が読めなければ材料の名前を添えて通さない', () => {
    expect(rowsToIngredients([{ name: ' ', amount: '2', unit: '個' }])).toEqual({ ok: true, value: [] })
    expect(rowsToIngredients([{ name: '卵', amount: 'たくさん', unit: '' }])).toEqual({
      ok: false,
      error: '卵の量「たくさん」が読めません',
    })
  })

  test('B-035: 画面から来た材料は、名前の無い行を捨て、名前・量・単位・書き添えがまったく同じ行を1つにする', () => {
    const result = parseIngredientList([
      { name: ' 卵 ', amount: 2, unit: '個' },
      { name: '卵', amount: 2, unit: '個' },
      { name: '卵', amount: 2, unit: null },
      { name: '卵', amount: 2, unit: '個', note: '常温' },
      { name: '  ', amount: 1, unit: null },
      { name: '水', amount: 200, unit: 'cc' },
      { name: '鶏  むね肉', amount: null, unit: null },
      'しょうゆ・みりん 各大さじ1',
    ])
    expect(result).toEqual({
      ok: true,
      value: [
        ing('卵', 2, '個'),
        ing('卵', 2, null),
        ing('卵', 2, '個', '常温'),
        ing('水', 200, 'ml'),
        ing('鶏 むね肉'),
        ing('しょうゆ', 1, '大さじ'),
        ing('みりん', 1, '大さじ'),
      ],
    })
    expect(parseIngredientList(undefined)).toEqual({ ok: true, value: [] })
  })

  test('B-036: 名前と書き添えは50文字、単位は10文字、量は10万、材料は60行まで。配列でなければ通さない', () => {
    const one = (i: Record<string, unknown>) => parseIngredientList([{ name: '卵', amount: null, unit: null, ...i }])
    expect(one({ name: 'あ'.repeat(INGREDIENT_NAME_MAX) }).ok).toBe(true)
    expect(one({ name: 'あ'.repeat(INGREDIENT_NAME_MAX + 1) })).toEqual({ ok: false, error: '材料の名前は50文字までです' })
    expect(one({ unit: 'あ'.repeat(INGREDIENT_UNIT_MAX) }).ok).toBe(true)
    expect(one({ unit: 'あ'.repeat(INGREDIENT_UNIT_MAX + 1) })).toEqual({ ok: false, error: '単位は10文字までです' })
    expect(one({ note: 'あ'.repeat(INGREDIENT_NAME_MAX) }).ok).toBe(true)
    expect(one({ note: 'あ'.repeat(INGREDIENT_NAME_MAX + 1) })).toEqual({ ok: false, error: '書き添えは50文字までです' })
    expect(one({ amount: 100_000 }).ok).toBe(true)
    expect(one({ amount: 100_001 })).toEqual({ ok: false, error: '量が大きすぎます' })
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `材料${i}`, amount: null, unit: null }))
    expect(parseIngredientList(rows(INGREDIENTS_MAX)).ok).toBe(true)
    expect(parseIngredientList(rows(INGREDIENTS_MAX + 1))).toEqual({ ok: false, error: '材料は60行までです' })
    expect(parseIngredientList('卵')).toEqual({ ok: false, error: '材料が読めませんでした' })
  })
})

const run = { seed: 20261216, numRuns: 500 }

type Amount = { text: string; value: number }
const whole = fc.integer({ min: 1, max: 9999 })
const fraction = fc
  .record({ n: fc.integer({ min: 1, max: 999 }), d: fc.integer({ min: 1, max: 999 }) })
  .map(({ n, d }): Amount => ({ text: `${n}/${d}`, value: n / d }))
const number: fc.Arbitrary<Amount> = fc.oneof(
  whole.map((a) => ({ text: String(a), value: a })),
  fc
    .record({ a: fc.integer({ min: 0, max: 999 }), digits: fc.stringMatching(/^\d{0,3}[1-9]$/) })
    .map(({ a, digits }) => ({ text: `${a}.${digits}`, value: Number(`${a}.${digits}`) })),
  fraction,
  fc
    .record({ a: whole, f: fraction, join: fc.constantFrom('と', ' と ', ' ') })
    .map(({ a, f, join }) => ({ text: `${a}${join}${f.text}`, value: a + f.value })),
)
const amount: fc.Arbitrary<Amount> = fc.oneof(
  number,
  fc
    .record({ low: number, high: number, dash: fc.constantFrom('〜', ' 〜 ', '~') })
    .map(({ low, high, dash }) => ({ text: `${low.text}${dash}${high.text}`, value: Math.max(low.value, high.value) })),
)

const NAMES = ['豚バラ肉', '玉ねぎ', 'しょうゆ', '卵', '水', '鶏もも肉', 'にんじん']
const UNITS = ['g', 'ml', '個', '本', '枚', '大さじ', '小さじ', 'カップ', 'かけ', 'パック', null]
const PARTS = [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4]
const ingredient: fc.Arbitrary<Ingredient> = fc.oneof(
  fc
    .record({
      name: fc.constantFrom(...NAMES),
      whole: fc.integer({ min: 0, max: 300 }),
      part: fc.constantFrom(...PARTS),
      unit: fc.constantFrom(...UNITS),
      note: fc.constantFrom('みじん切り', '薄切り', undefined),
    })
    .filter(({ whole, part }) => whole + part > 0)
    .map(({ name, whole, part, unit, note }) => ing(name, whole + part, unit, note)),
  fc
    .record({ name: fc.constantFrom(...NAMES), unit: fc.constantFrom('少々', '適量', null) })
    .map(({ name, unit }) => ing(name, null, unit)),
)

describe('プロパティ(P)', () => {
  test('P-001: 量の欄の整数・小数・分数・帯分数・幅のある量は、何桁でも、その数(幅は多いほう)として読む', () => {
    fc.assert(
      fc.property(amount, ({ text, value }) => {
        expect(parseAmountText(text)).toEqual({ ok: true, value })
      }),
      run,
    )
  })

  test('P-002: 量の前後に数でない文字がついていれば、量の欄は通さない', () => {
    fc.assert(
      fc.property(amount, fc.constantFrom('約', 'x', '大'), fc.constantFrom('強', '本', 'g'), fc.boolean(), (a, before, after, front) => {
        expect(parseAmountText(front ? `${before}${a.text}` : `${a.text}${after}`).ok).toBe(false)
      }),
      run,
    )
  })

  test('P-003: 材料を見せた文字をもう一度読むと、同じ材料に戻る', () => {
    fc.assert(
      fc.property(ingredient, (i) => {
        expect(parseIngredientText(ingredientLabel(i))).toEqual([i])
      }),
      run,
    )
  })
})
