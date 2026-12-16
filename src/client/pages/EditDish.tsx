import { useNavigate, useParams } from '@solidjs/router'
import { createMemo } from 'solid-js'
import { fieldsFromDish } from '~/lib/form-draft'
import { client, getDish, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { DishForm } from '../components/DishForm'
import { Icon } from '../components/Icon'
import { removeDishPhoto, uploadDishPhoto } from '../photo-upload'

export function EditDishPage() {
  const params = useParams<{ id: string }>()
  const navigate = useNavigate()
  const data = createMemo(() => getDish(params.id))
  const dish = () => data().dish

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
          class="flex min-h-11 w-fit items-center gap-0.5 pr-3 text-sm text-stone-500"
        >
          <Icon name="chevronLeft" class="size-4" />
          もどる
        </a>
        <h1 class="mb-4 mt-1 text-xl font-bold">料理を編集</h1>

        <DishForm
          initial={fieldsFromDish(dish())}
          ownPhotoKey={dish().ownPhotoKey}
          submitLabel="保存する"
          onSubmit={async (input, photo) => {
            const id = dish().id
            const previous = dish().ownPhotoKey
            await send(() => client.api.dishes[':id'].$put({ param: { id }, json: input }))
            if (photo.kind === 'new') await uploadDishPhoto(id, photo.photo, previous)
            if (photo.kind === 'remove') await removeDishPhoto(id, previous)
            navigate(`/dishes/${encodeURIComponent(id)}`)
          }}
        />

        <section class="mt-10 flex flex-col items-end gap-2 rounded-xl border border-red-200 bg-red-50/50 p-3">
          <p class="w-full text-sm text-stone-600">
            料理を削除すると、{dish().count}件の記録と反応・コメント・写真、この料理の予定もすべて消えます。
          </p>
          <ConfirmButton label="この料理を削除" confirmLabel="削除する" onConfirm={remove} />
        </section>
      </Boundary>
    </main>
  )
}
