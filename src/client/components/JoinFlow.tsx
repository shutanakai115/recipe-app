import { useNavigate } from '@solidjs/router'
import { For, Show, createSignal } from 'solid-js'
import { MAX_MEMBERS } from '~/lib/members'
import {
  type InvitePreview,
  clearOfflineCaches,
  client,
  errorMessage,
  getMe,
  send,
  setSignedOut,
} from '../api'
import { Icon } from './Icon'

const inputClass =
  'w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-brand-500'

const NEW = '__new__'

export function JoinFlow(props: {
  invite: { token: string } | { code: string }
  preview: InvitePreview
}) {
  const navigate = useNavigate()
  const [choice, setChoice] = createSignal<string | null>(() => props.preview.mover?.id ?? null)
  const [newName, setNewName] = createSignal('')
  const [deviceName, setDeviceName] = createSignal(() => props.preview.suggestedDeviceName)
  const [busy, setBusy] = createSignal(false)
  const [error, setError] = createSignal<string | null>(null)

  const canSubmit = () =>
    !busy() && (choice() === NEW ? !!newName().trim() : choice() !== null)

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canSubmit()) return
    setBusy(true)
    setError(null)
    try {
      const as =
        choice() === NEW ? { newMemberName: newName() } : { memberId: choice()! }
      await send(
        () =>
          client.api.join.$post({ json: { ...props.invite, ...as, deviceName: deviceName() } }),
        { revalidate: false },
      )
      await clearOfflineCaches()
      await getMe().catch(() => undefined)
      setSignedOut(false)
      navigate('/', { replace: true })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const option = (selected: boolean) => [
    'flex min-h-12 w-full items-center gap-3 rounded-xl border px-4 text-left',
    selected ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700' : 'border-stone-300 bg-white',
  ]

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <Show
        when={props.preview.mover}
        fallback={
          <>
            <div>
              <p class="text-sm text-stone-500">{props.preview.household.name}に入ります</p>
              <h2 class="text-xl font-bold">あなたは誰ですか</h2>
            </div>
            <div class="flex flex-col gap-2" role="radiogroup" aria-label="あなたは誰ですか">
              <For keyed={(item) => item.id} each={props.preview.members}>
                {(member) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={choice() === member().id ? 'true' : 'false'}
                    class={option(choice() === member().id)}
                    onClick={() => setChoice(member().id)}
                  >
                    {member().name}
                  </button>
                )}
              </For>
              <Show
                when={props.preview.canAddMember}
                fallback={
                  <p class="rounded-xl bg-stone-100 px-3 py-2.5 text-sm text-stone-600">
                    メンバーは{MAX_MEMBERS}人までなので、新しい人は足せません
                  </p>
                }
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={choice() === NEW ? 'true' : 'false'}
                  class={option(choice() === NEW)}
                  onClick={() => setChoice(NEW)}
                >
                  <Icon name="plus" class="size-4" />
                  新しい人
                </button>
                <Show when={choice() === NEW}>
                  <input
                    maxlength={20}
                    placeholder="名前"
                    aria-label="新しい人の名前"
                    class={inputClass}
                    value={newName()}
                    onInput={(e) => setNewName(e.currentTarget.value)}
                  />
                </Show>
              </Show>
            </div>
          </>
        }
      >
        {(mover) => (
          <div>
            <p class="text-sm text-stone-500">{props.preview.household.name}の新しいアドレスに移ります</p>
            <h2 class="text-xl font-bold">{mover().name}として入ります</h2>
          </div>
        )}
      </Show>

      <label class="flex flex-col gap-1">
        <span class="text-sm text-stone-600">この端末の名前(なくてもよい)</span>
        <input
          maxlength={30}
          placeholder="例: わたしの iPhone"
          class={inputClass}
          value={deviceName()}
          onInput={(e) => setDeviceName(e.currentTarget.value)}
        />
      </label>

      <Show when={error()}>{(message) => <p class="text-sm text-red-600">{message()}</p>}</Show>

      <button
        type="submit"
        disabled={!canSubmit()}
        class="min-h-12 rounded-xl bg-brand-600 font-semibold text-white active:bg-brand-700 disabled:bg-stone-300"
      >
        {busy() ? '入っています…' : '入る'}
      </button>
    </form>
  )
}
