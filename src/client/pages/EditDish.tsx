import { useBeforeLeave, useNavigate, useParams } from '@solidjs/router'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogTitle,
} from '@ui-sdk/solid/alert-dialog'
import { createMemo, createSignal } from 'solid-js'
import { type FormSnapshot, fieldsFromDish, isDirty } from '~/lib/form-draft'
import { client, getDish, send } from '../api'
import { Boundary, Title } from '../components/Boundary'
import { ConfirmButton } from '../components/ConfirmButton'
import { DishForm } from '../components/DishForm'
import { Icon } from '../components/Icon'
import { type ResizedPhoto, removeDishPhoto, uploadDishPhoto } from '../photo-upload'

export function EditDishPage() {
  const params = useParams<{ id: string }>()
  const navigate = useNavigate()
  const data = createMemo(() => getDish(params.id))
  const dish = () => data().dish
  const initial = createMemo(() => fieldsFromDish(dish()))
  const [leaveTo, setLeaveTo] = createSignal<(() => void) | null>(null)
  let current: FormSnapshot<ResizedPhoto> | null = null
  let done = false

  useBeforeLeave((event) => {
    if (done || event.defaultPrevented || !current || !isDirty(initial(), current)) return
    event.preventDefault()
    setLeaveTo(() => () => event.retry(true))
  })

  const leave = (to: string, options?: { replace: boolean }) => {
    done = true
    navigate(to, options)
  }

  const remove = async () => {
    await send(() => client.api.dishes[':id'].$delete({ param: { id: dish().id } }), {
      revalidate: false,
    })
    leave('/dishes', { replace: true })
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
          initial={initial()}
          ownPhotoKey={dish().ownPhotoKey}
          submitLabel="保存する"
          onChange={(snapshot) => {
            current = snapshot
          }}
          onSubmit={async (input, photo) => {
            const id = dish().id
            const previous = dish().ownPhotoKey
            await send(() => client.api.dishes[':id'].$put({ param: { id }, json: input }))
            if (photo.kind === 'new') await uploadDishPhoto(id, photo.photo, previous)
            if (photo.kind === 'remove') await removeDishPhoto(id, previous)
            leave(`/dishes/${encodeURIComponent(id)}`)
          }}
        />

        <section class="mt-10 flex flex-col items-end gap-2 rounded-xl border border-red-200 bg-red-50/50 p-3">
          <p class="w-full text-sm text-stone-600">
            料理を削除すると、{dish().count}件の記録と反応・コメント・写真、この料理の予定もすべて消えます。
          </p>
          <ConfirmButton label="この料理を削除" confirmLabel="削除する" onConfirm={remove} />
        </section>
      </Boundary>
      <AlertDialog
        open={leaveTo() !== null}
        onOpenChange={(open, details) => {
          if (open) return
          const go = leaveTo()
          setLeaveTo(null)
          if (details.returnValue === 'discard') go?.()
        }}
      >
        <AlertDialogBackdrop class="bg-stone-900/40" />
        <AlertDialogContent class="fixed inset-x-4 top-1/3 z-50 mx-auto flex max-w-sm flex-col gap-4 rounded-2xl bg-white p-5 shadow-xl outline-none">
          <AlertDialogTitle class="text-lg font-bold">変更を保存していません</AlertDialogTitle>
          <div class="flex flex-col gap-2">
            <AlertDialogClose
              value="discard"
              class="min-h-12 rounded-xl bg-red-600 font-semibold text-white active:bg-red-700"
            >
              変更を捨てて戻る
            </AlertDialogClose>
            <AlertDialogClose class="min-h-12 rounded-xl border border-stone-300 font-semibold text-stone-700 active:bg-stone-50">
              編集を続ける
            </AlertDialogClose>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  )
}
