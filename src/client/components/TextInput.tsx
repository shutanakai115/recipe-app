import { Input, InputGroup } from '@ui-sdk/solid/input'
import { Show, omit } from 'solid-js'
import { Icon, type IconName } from './Icon'

export function TextInput(props: Parameters<typeof Input>[0] & { icon?: IconName }) {
  const rest = omit(props, 'icon')
  return (
    <InputGroup class="flex min-h-11 items-center gap-2 rounded-full border-2 border-ink bg-surface px-3.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
      <Show when={props.icon}>{(icon) => <Icon name={icon()} class="size-4 text-ink/70" />}</Show>
      <Input {...rest} class="min-w-0 flex-1 bg-transparent py-2 text-base font-bold outline-none placeholder:font-medium placeholder:text-ink/50" />
    </InputGroup>
  )
}
