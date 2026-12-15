// 材料の入力欄に打った・貼った文を、LLM で名前・量・単位に分ける。
// モデルは scripts/ingredient-reading-bench の精度比べで選んだもの(11件・61行を3回とも全部正解、1回 14 Neuron・1.1秒)
export const INGREDIENT_MODEL = '@cf/openai/gpt-oss-20b'

// 量の決まりは ingredients.ts の Ingredient と同じ(幅は多い方、分数は小数、量の無いものは unit に語を置く)
export const INGREDIENT_READING_PROMPT = `あなたは料理の材料を読み取る係です。
入力は材料の入力欄に打った文や、レシピサイトの材料欄・SNS の説明文から貼った文です。材料と、その量・単位だけを JSON で返してください。

決まり:
- 材料だけを返す。見出し(「材料(2人分)」「合わせ調味料」「A」)、作り方、ハッシュタグ、感想は入れない。材料が無ければ空の配列
- name は書いてあるとおりの材料名。頭の記号・絵文字・(A) のような印は外す。「塩・こしょう 適量」「しょうゆ・酢 各大さじ1」のようにまとめて書いた材料は1つずつに分ける
- amount は数。分数は小数にする(1/2 → 0.5、1と1/2 → 1.5、4分の1 → 0.25)。「3〜4個」のような幅は多い方(4)。全角数字は半角として読む
- unit は単位。大さじ・小さじ・カップ・g・ml・個・本・枚・かけ・つまみ・缶・株・玉・丁 など書いてあるとおりに。cc は ml にする
- 量が「少々」「適量」「お好みで」のように数で無いときは amount を null にし、unit にその語を入れる
- 量が書いてない材料は amount と unit を null にする
- 大きさ(小・中・大)やかっこの中の補足は name にも unit にも入れない`

// json_schema を受け付けるモデルに渡す形
export const INGREDIENT_READING_SCHEMA = {
  type: 'object',
  properties: {
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          amount: { type: ['number', 'null'] },
          unit: { type: ['string', 'null'] },
        },
        required: ['name', 'amount', 'unit'],
      },
    },
  },
  required: ['ingredients'],
} as const
