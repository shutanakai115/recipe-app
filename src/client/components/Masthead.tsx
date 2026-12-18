import type { JSX } from '@solidjs/web'

export function Masthead(props: { class?: JSX.ClassValue }) {
  return (
    <p
      role="img"
      aria-label="uMaクッキング"
      class={[
        'flex items-baseline font-display text-[25px] leading-none text-surface [paint-order:stroke_fill] [text-shadow:3px_3px_0_var(--color-accent)] [-webkit-text-stroke:2px_var(--color-ink)]',
        props.class,
      ]}
    >
      <span>u</span>
      <span class="inline-block [transform:rotate(180deg)_translateY(-3px)] [text-shadow:-3px_-3px_0_var(--color-accent)]">
        W
      </span>
      <span>a</span>
      <span class="ml-0.75 text-xl">クッキング</span>
    </p>
  )
}
