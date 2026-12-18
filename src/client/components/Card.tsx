import type { JSX } from '@solidjs/web'
import { omit } from 'solid-js'

export function Card(props: JSX.HTMLAttributes<HTMLElement> & { raised?: boolean }) {
  const rest = omit(props, 'raised', 'class')
  return (
    <article
      {...rest}
      class={[
        'border-ink bg-surface text-ink',
        props.raised ? 'rounded-2xl border-[2.5px] shadow-hard' : 'rounded-[14px] border-2',
        props.class,
      ]}
    />
  )
}
