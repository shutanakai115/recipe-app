import { Show, createSignal, onSettled, untrack } from 'solid-js'
import { type NewDishStart, newDishStart } from '~/lib/form-draft'
import { client, send } from '../api'
import { clearNewDishDraft, loadNewDishDraft, saveNewDishDraft } from '../new-dish-draft'
import { type ResizedPhoto, uploadDishPhoto } from '../photo-upload'
import { DishForm } from './DishForm'

export type SavedDish = { id: string; name: string; photoError: boolean }

export function NewDishForm(props: {
  sharedUrl?: string
  name?: string
  submitLabel: string
  registeredLabel?: string
  onOpenRegistered: (dish: { id: string; name: string }) => void
  onSaved: (dish: SavedDish) => void | Promise<void>
}) {
  const [start, setStart] = createSignal<NewDishStart<ResizedPhoto> | null>(null)

  onSettled(() => {
    let open = true
    const sharedUrl = untrack(() => props.sharedUrl ?? '')
    const name = untrack(() => props.name ?? '')
    void loadNewDishDraft().then((draft) => {
      if (!open) return
      const form = newDishStart(draft, sharedUrl)
      setStart(form.restored ? form : { ...form, fields: { ...form.fields, name } })
    })
    return () => {
      open = false
    }
  })

  return (
    <Show when={start()} keyed>
      {(form) => (
        <DishForm
          initial={form.fields}
          initialPhoto={form.photo}
          importInitialLink={!form.restored}
          pasteLabel="コピーしたリンクで登録"
          onOpenRegistered={props.onOpenRegistered}
          registeredLabel={props.registeredLabel}
          onChange={(snapshot) => void saveNewDishDraft(snapshot)}
          onClear={form.restored ? () => setStart(newDishStart(null, '')) : undefined}
          submitLabel={props.submitLabel}
          onSubmit={async (dish, photo) => {
            const result = await send(() => client.api.dishes.$post({ json: dish }))
            const photoError =
              photo.kind === 'new'
                ? await uploadDishPhoto(result.id, photo.photo, null).then(
                    () => false,
                    () => true,
                  )
                : false
            void clearNewDishDraft()
            await props.onSaved({ id: result.id, name: dish.name?.trim() ?? '', photoError })
          }}
        />
      )}
    </Show>
  )
}
