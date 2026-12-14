import { useNavigate, useParams } from '@solidjs/router'
import { Show, createMemo, createSignal } from 'solid-js'
import { parseIngredientLines } from '~/lib/dishes'
import { client, errorMessage, getDish, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

export function EditDishPage() {
  const params = useParams<{ id: string }>()
  const navigate = useNavigate()
  const data = createMemo(() => getDish(params.id))
  const dish = () => data().dish

  const [name, setName] = createSignal(() => dish().name)
  const [url, setUrl] = createSignal(() => dish().referenceUrl ?? '')
  const [ingredients, setIngredients] = createSignal(() => dish().ingredients.join('\n'))
  const [memo, setMemo] = createSignal(() => dish().memo ?? '')
  const [error, setError] = createSignal<string | null>(null)
  const [saving, setSaving] = createSignal(false)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await send(() =>
        client.api.dishes[':id'].$put({
          param: { id: dish().id },
          json: {
            name: name(),
            referenceUrl: url(),
            ingredients: parseIngredientLines(ingredients()),
            memo: memo(),
          },
        }),
      )
      navigate(`/dishes/${encodeURIComponent(dish().id)}`)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    await send(() => client.api.dishes[':id'].$delete({ param: { id: dish().id } }), {
      revalidate: false,
    })
    navigate('/dishes', { replace: true })
  }

  return (
    <main class="px-4 pt-4">
      <Boundary>
        <Title text="料理の編集" />
        <a
          href={`/dishes/${encodeURIComponent(dish().id)}`}
          class="flex min-h-11 w-fit items-center pr-3 text-sm text-stone-500"
        >
          ← もどる
        </a>
        <h1 class="mb-4 mt-1 text-xl font-bold">料理を編集</h1>

        <form class="flex flex-col gap-4" onSubmit={submit}>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">料理名</span>
            <input
              required
              class={inputClass}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">参考リンク</span>
            <input
              type="url"
              inputmode="url"
              placeholder="https://"
              class={inputClass}
              value={url()}
              onInput={(e) => setUrl(e.currentTarget.value)}
            />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">材料(1行に1つ)</span>
            <textarea
              rows={5}
              class={inputClass}
              value={ingredients()}
              onInput={(e) => setIngredients(e.currentTarget.value)}
            />
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-sm font-medium text-stone-600">メモ</span>
            <textarea
              rows={3}
              class={inputClass}
              value={memo()}
              onInput={(e) => setMemo(e.currentTarget.value)}
            />
          </label>

          <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

          <button
            type="submit"
            disabled={saving() || !name().trim()}
            class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
          >
            {saving() ? '保存中…' : '保存する'}
          </button>
        </form>

        <section class="mt-10 flex flex-col items-end gap-2 rounded-xl border border-red-200 bg-red-50/50 p-3">
          <p class="w-full text-sm text-stone-600">
            料理を削除すると、{dish().count}件の記録と★・写真、この料理の予定もすべて消えます。
          </p>
          <ConfirmButton label="この料理を削除" confirmLabel="削除する" onConfirm={remove} />
        </section>
      </Boundary>
    </main>
  )
}
