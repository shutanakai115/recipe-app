import fc from 'fast-check'
import { describe, expect, test } from 'vitest'
import { INGREDIENTS_MAX } from './ingredients'
import { MUSE_COLUMNS, importedMemo, musePrompt, readMuseCsv } from './muse-csv'

const COURSES = [
  { id: 't-staple', name: '主食' },
  { id: 't-main', name: '主菜' },
  { id: 't-side', name: '副菜' },
]

const REEL = 'https://www.instagram.com/reel/TEST1/'

const csv = (...rows: string[]) => [MUSE_COLUMNS, ...rows].join('\n')

function rowsOf(text: string) {
  const read = readMuseCsv(text, COURSES)
  if (!read.ok) throw new Error(read.error)
  return read.rows
}

const draftOf = (text: string) => rowsOf(text)[0]!.draft

const memo = (parts: Partial<Parameters<typeof importedMemo>[0]>) =>
  importedMemo({ reasons: '', memo: '', author: '', ...parts })

describe('振る舞い(B)', () => {
  test('B-001: Muse の CSV の1行が、料理名・リンク・品目・人数・材料・作り方の入った下書きになる', () => {
    const rows = rowsOf(
      csv(`1,鶏むねのレモン蒸し,${REEL},主菜,2人分,"鶏むね肉 1枚\n塩 少々",レンジで5分,不明,cook.hanako,`),
    )
    expect(rows).toEqual([
      {
        draft: {
          name: '鶏むねのレモン蒸し',
          referenceUrl: REEL,
          tagIds: ['t-main'],
          servings: 2,
          ingredients: [
            { name: '鶏むね肉', amount: 1, unit: '枚' },
            { name: '塩', amount: null, unit: '少々' },
          ],
          memo: 'レンジで5分\n\n【投稿者】@cook.hanako',
          imageUrl: null,
          missingReason: null,
        },
        author: 'cook.hanako',
      },
    ])
  })

  test('B-002: コードの囲み(```)の中の CSV を読み、囲みの外の文は読まない', () => {
    const text = `はい, まとめました。\n\`\`\`csv\n${csv('1,焼きそば,,主食,,,,,,')}\n\`\`\`\nほかに, 作り置きの表も作れます`
    expect((rowsOf(text)).map((r) => r.draft.name)).toEqual(['焼きそば'])
  })

  test('B-003: 囲みの終わりが欠けていても、見出しの行から最後まで読む', () => {
    const text = `はい, どうぞ\n\`\`\`\n${csv('1,焼きそば,,主食,,,,,,', '2,冷ややっこ,,副菜,,,,,,')}`
    expect((rowsOf(text)).map((r) => r.draft.name)).toEqual(['焼きそば', '冷ややっこ'])
  })

  test('B-004: 囲みが2つに分かれていても続けて読み、2つ目の見出しの行は料理にしない', () => {
    const text = `\`\`\`\n${csv('1,焼きそば,,,,,,,,')}\n\`\`\`\n続きです。\n\`\`\`\n${csv('2,冷ややっこ,,,,,,,,')}\n\`\`\``
    expect((rowsOf(text)).map((r) => r.draft.name)).toEqual(['焼きそば', '冷ややっこ'])
  })

  test('B-005: 囲みが無ければ、見出しの行より前の文は読み飛ばす', () => {
    const text = `CSV です, どうぞ。\n${csv('1,焼きそば,,,,,,,,')}`
    expect((rowsOf(text)).map((r) => r.draft.name)).toEqual(['焼きそば'])
  })

  test('B-006: 先頭の BOM・Windows の改行・セルの中の改行とカンマがあっても読める', () => {
    const text = `\uFEFF${MUSE_COLUMNS}\r\n1,鶏むねのレモン蒸し,${REEL},主菜,2人分,"鶏むね肉 1枚\r\n塩 少々","切る, 蒸す",,,\r\n`
    const draft = draftOf(text)
    expect(draft.ingredients.map((i) => i.name)).toEqual(['鶏むね肉', '塩'])
    expect(draft.memo).toBe('切る, 蒸す')
  })

  test('B-007: 列の名前の言い換え(メニュー名・URL・材料で始まる列・作り方)も読み、列の並びは問わない', () => {
    const text = ['作り方,材料（3人分）,URL,メニュー名', `炒める,キャベツ 1/4個,${REEL},回鍋肉`].join('\n')
    expect(draftOf(text)).toMatchObject({
      name: '回鍋肉',
      referenceUrl: REEL,
      ingredients: [{ name: 'キャベツ', amount: 0.25, unit: '個' }],
      memo: '炒める',
    })
  })

  test('B-008: レシピ名・リンク・手順・メモの列名と、全角や空白の入った列名も読む', () => {
    const text = ['レシピ名, リンク ,手順,ＵＲＬ', `回鍋肉,${REEL},炒める,https://example.com/other`].join('\n')
    expect(draftOf(text)).toMatchObject({ name: '回鍋肉', referenceUrl: REEL, memo: '炒める' })
    const other = ['料理,投稿URL,メモ', `回鍋肉,${REEL},炒める`].join('\n')
    expect(draftOf(other)).toMatchObject({ name: '回鍋肉', referenceUrl: REEL, memo: '炒める' })
    const third = ['投稿のURL', REEL].join('\n')
    expect(draftOf(third)).toMatchObject({ name: null, referenceUrl: REEL })
  })

  test('B-009: 似た名前のほかの列(料理の種類・元のリンク・元の人数・下準備の材料など)は読まない', () => {
    const decoys = ['料理の種類', 'おすすめ料理', 'リンクの種類', '元のリンク', '主な品目', '元の人数', '下準備の材料', '調理メモ', '元の投稿者', '再要確認']
    const header = [...decoys, '料理名'].join(',')
    const values = ['主菜', 'カレー', 'https://example.com/kind', 'https://example.com/x', '主菜', '4人分', '卵 1個', '焼く', 'someone', '料理名は推定', '回鍋肉']
    expect(draftOf([header, values.join(',')].join('\n'))).toEqual({
      name: '回鍋肉',
      referenceUrl: null,
      tagIds: [],
      servings: null,
      ingredients: [],
      memo: null,
      imageUrl: null,
      missingReason: null,
    })
  })

  test('B-010: 品目・人数・投稿者・要確認の列は、名前の後ろに説明が付いていても読む', () => {
    const text = ['料理名,品目（複数可）,人数（目安）,投稿者（アカウント）,要確認（理由）', '回鍋肉,主菜,3人分,cook.hanako,料理名は推定'].join('\n')
    expect(draftOf(text)).toMatchObject({
      tagIds: ['t-main'],
      servings: 3,
      memo: '【取り込みメモ】\n・料理名は投稿から推して付けました\n\n【投稿者】@cook.hanako',
    })
  })

  test('B-011: 同じ意味の列が2つあれば、左の列を読む', () => {
    const text = ['料理名,メニュー名', '回鍋肉,ホイコーロー'].join('\n')
    expect((draftOf(text)).name).toBe('回鍋肉')
  })

  test('B-012: No と元の人数の列は使わない', () => {
    const draft = draftOf(csv('18-1,回鍋肉,,,2人分,,,4人分,,'))
    expect(draft.servings).toBe(2)
    expect(JSON.stringify(draft)).not.toContain('18-1')
  })

  test('B-013: 料理名かリンクのどちらかがあれば1件、どちらも無い行は数えない', () => {
    const rows = rowsOf(csv('1,回鍋肉,,,,,,,,', `2,,${REEL},,,,,,,`, '3,,,主菜,2人分,キャベツ 1個,炒める,,,', ',,,,,,,,,'))
    expect(rows.map((r) => [r.draft.name, r.draft.referenceUrl])).toEqual([
      ['回鍋肉', null],
      [null, REEL],
    ])
  })

  test('B-014: 料理名かリンクの列が見つからない文は、読めなかったと言う', () => {
    expect(readMuseCsv('品目,人数\n主菜,2人分', COURSES)).toEqual({
      ok: false,
      error: '料理名かリンクの列が見つかりませんでした。Muse の答えの CSV をそのまま貼ってください',
    })
    expect(readMuseCsv('', COURSES)).toMatchObject({ ok: false })
  })

  test('B-015: 見出しだけで料理の行が無い CSV は、料理の行が無いと言う', () => {
    expect(readMuseCsv(csv(',,,主菜,,,,,,'), COURSES)).toEqual({
      ok: false,
      error: 'CSV に料理の行がありませんでした',
    })
  })

  test('B-016: リンクは追跡用の値を消して整え、リンクの前後の文は捨てる', () => {
    const draft = draftOf(csv(`1,回鍋肉,リール ${REEL}?igsh=abc&utm_source=ig 見てね,,,,,,,`))
    expect(draft.referenceUrl).toBe(REEL)
  })

  test('B-017: リンクとして読めない値はリンクにしない', () => {
    expect((draftOf(csv('1,回鍋肉,リンクなし,,,,,,,'))).referenceUrl).toBeNull()
  })

  test('B-018: 品目は「・」で分け、家の品目と同じ名前のものを付ける。家に無い品目は付けない', () => {
    const draft = draftOf(csv('1,オムライス,,主食・ 主菜 ・おつまみ・主食,,,,,,'))
    expect(draft.tagIds).toEqual(['t-staple', 't-main'])
  })

  test('B-019: 人数の「2人分」は2人分のレシピになり、数の無い人数や大きすぎる人数は空のまま', () => {
    expect((draftOf(csv('1,回鍋肉,,,３人分,,,,,'))).servings).toBe(3)
    expect((draftOf(csv('1,回鍋肉,,,不明,,,,,'))).servings).toBeNull()
    expect((draftOf(csv('1,回鍋肉,,,0人分,,,,,'))).servings).toBeNull()
    expect((draftOf(csv('1,回鍋肉,,,999人分,,,,,'))).servings).toBeNull()
  })

  test('B-020: 材料は1行に1つ、ルールで名前と量と単位に分ける(LLM には読ませない)', () => {
    const draft = draftOf(csv('1,鮭のちゃんちゃん焼き,,,,"生鮭 2切れ\nキャベツ 1/8個\n味噌 大さじ2",,,,'))
    expect(draft.ingredients).toEqual([
      { name: '生鮭', amount: 2, unit: '切れ' },
      { name: 'キャベツ', amount: 0.125, unit: '個' },
      { name: '味噌', amount: 2, unit: '大さじ' },
    ])
  })

  test('B-021: 材料の「分量不明」「分量記載なし」「記載なし」「お好みの量」は、量が分からないという意味なので消す', () => {
    const draft = draftOf(
      csv('1,親子丼,,,,"鶏もも肉 分量不明\n大葉 分量不明（なくても可）\n分量記載なし\n三つ葉 記載なし\n七味 お好みの量",,,,'),
    )
    expect(draft.ingredients).toEqual([
      { name: '鶏もも肉', amount: null, unit: null },
      { name: '大葉', amount: null, unit: null, note: 'なくても可' },
      { name: '三つ葉', amount: null, unit: null },
      { name: '七味', amount: null, unit: null },
    ])
  })

  test('B-022: 「たっぷり」「適量」「少々」は書いてあるまま残す', () => {
    const draft = draftOf(csv('1,カルボナーラ,,,,"粉チーズ たっぷり\n黒こしょう 適量\n塩 少々",,,,'))
    expect(draft.ingredients).toEqual([
      { name: '粉チーズ たっぷり', amount: null, unit: null },
      { name: '黒こしょう', amount: null, unit: '適量' },
      { name: '塩', amount: null, unit: '少々' },
    ])
  })

  test('B-023: 材料は1品60行までで、それより後ろは入れない', () => {
    const lines = Array.from({ length: INGREDIENTS_MAX + 1 }, (_, i) => `材料${i + 1} 1個`).join('\n')
    const draft = draftOf(csv(`1,具だくさん鍋,,,,"${lines}",,,,`))
    expect(draft.ingredients).toHaveLength(INGREDIENTS_MAX)
    expect(draft.ingredients.at(-1)?.name).toBe(`材料${INGREDIENTS_MAX}`)
  })

  test('B-024: 材料の列が空の料理は、材料なしで取り込む', () => {
    expect((draftOf(csv('1,回鍋肉,,,,"分量不明\n ",,,,'))).ingredients).toEqual([])
  })

  test('B-025: 料理名の中の改行や続く空白は1つの空白にし、100文字までにする', () => {
    expect((draftOf(csv('1,"鶏むねの\n  レモン蒸し ",,,,,,,,'))).name).toBe('鶏むねの レモン蒸し')
    const long = `${'あ'.repeat(99)} い`
    expect((draftOf(csv(`1,${long},,,,,,,,`))).name).toBe('あ'.repeat(99))
  })

  test('B-026: 投稿者は先頭の @ を外して覚え、無ければ空', () => {
    const rows = rowsOf(csv('1,回鍋肉,,,,,,, ＠cook.hanako ,', '2,青椒肉絲,,,,,,,@ ,'))
    expect(rows.map((r) => r.author)).toEqual(['cook.hanako', null])
  })

  test('B-027: 要確認の理由は、作り方の先頭の【取り込みメモ】に、何が起きていて何をすればよいかの文で1行ずつ書く', () => {
    expect(
      memo({ reasons: '人数不明のため元の分量／材料・分量が読み取れず要確認／料理名は推定', memo: '1. きのこを切る' }),
    ).toBe(
      [
        '【取り込みメモ】',
        '・何人分のレシピか書いてありませんでした。量は元のレシピのままです',
        '・材料が足りないかもしれません。動画で確かめてください',
        '・料理名は投稿から推して付けました',
        '',
        '1. きのこを切る',
      ].join('\n'),
    )
  })

  test('B-028: 知らない理由は書かれたまま1行ずつ載せる', () => {
    expect(memo({ reasons: ' レンジ出力不明のため未換算 ／／重複の可能性' })).toBe(
      '【取り込みメモ】\n・レンジ出力不明のため未換算\n・重複の可能性',
    )
  })

  test('B-029: 知っている理由に補足が続くときは、文のあとに補足を残す', () => {
    expect(memo({ reasons: '材料・分量が読み取れず要確認（チーズの分量なし）' })).toBe(
      '【取り込みメモ】\n・材料が足りないかもしれません。動画で確かめてください（チーズの分量なし）',
    )
  })

  test('B-030: 「要確認」という言葉は【取り込みメモ】に出さない', () => {
    expect(memo({ reasons: '手順が読み取れず要確認／要確認' })).toBe('【取り込みメモ】\n・手順が読み取れず')
    expect(memo({ reasons: '人数表記が要確認のため元の分量' })).toBe('【取り込みメモ】\n・人数表記がはっきりしないため元の分量')
  })

  test('B-031: 投稿者は作り方の最後に「【投稿者】@名前」で書き、@ は重ねない', () => {
    expect(memo({ memo: '炒める', author: '@cook.hanako' })).toBe('炒める\n\n【投稿者】@cook.hanako')
    expect(memo({ reasons: '料理名は推定', author: 'cook.hanako' })).toBe(
      '【取り込みメモ】\n・料理名は投稿から推して付けました\n\n【投稿者】@cook.hanako',
    )
  })

  test('B-032: 理由も作り方も投稿者も無ければ、作り方は空', () => {
    expect(memo({ reasons: ' ／ ', memo: '  ', author: ' @ ' })).toBeNull()
  })

  test('B-033: Muse に頼む文には、コレクションの名前と、そのまま貼れる列の見出しが入る', () => {
    const prompt = musePrompt('  今週の  作り置き ')
    expect(prompt).toContain('コレクション「今週の 作り置き」')
    expect(prompt.split('\n')).toContain(MUSE_COLUMNS)
  })

  test('B-034: コレクションの名前が空なら、保存した投稿から頼む', () => {
    expect(musePrompt(' ')).toMatch(/^Instagram で保存した投稿のリールと投稿から/)
  })

  test('B-035: 頼む文は、投稿の URL のまま・コードの囲み・推測で材料を足さない・読み取れなければ要確認の列に書く、を頼み、動画の中の文字や話は頼まない', () => {
    const prompt = musePrompt('レシピ')
    expect(prompt).toContain('投稿の URL をそのまま')
    expect(prompt).toContain('```')
    expect(prompt).toContain('書いていない材料を推測で足さないでください')
    expect(prompt).toContain('材料が読み取れなかった料理は、要確認の列に')
    expect(prompt).not.toMatch(/動画の中|話している|音声/)
  })
})

const run = { seed: 20261216, numRuns: 500 }

describe('プロパティ(P)', () => {
  test('P-001: どんな理由が並んでも、【取り込みメモ】に「要確認」の言葉は出ない', () => {
    const reason = fc.string({ unit: fc.constantFrom('要', '確', '認', '／', '材料・分量が読み取れず', 'あ', ' ') })
    fc.assert(
      fc.property(reason, (reasons) => {
        expect(memo({ reasons }) ?? '').not.toContain('要確認')
      }),
      run,
    )
  })
})
