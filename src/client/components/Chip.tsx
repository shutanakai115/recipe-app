import type { JSX } from '@solidjs/web'

const tones = {
  surface: 'bg-surface text-ink',
  highlight: 'bg-highlight text-ink',
  done: 'bg-done text-surface',
  ink: 'bg-ink text-surface',
}

export function Chip(props: { tone?: keyof typeof tones; class?: JSX.ClassValue; children: JSX.Element }) {
  return (
    <span
      class={[
        'inline-flex items-center gap-1 rounded-full border-2 border-ink px-2 text-[11px] leading-5 font-black whitespace-nowrap',
        tones[props.tone ?? 'surface'],
        props.class,
      ]}
    >
      {props.children}
    </span>
  )
}
