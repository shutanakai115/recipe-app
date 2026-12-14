import { type LinkKind, classifyLink } from '~/lib/link'

const badgeColors: Record<LinkKind, string> = {
  'instagram-reel': 'bg-pink-100 text-pink-700',
  'instagram-post': 'bg-fuchsia-100 text-fuchsia-700',
  cookpad: 'bg-orange-100 text-orange-700',
  youtube: 'bg-red-100 text-red-700',
  web: 'bg-stone-200 text-stone-700',
}

export function LinkBadge(props: { url: string }) {
  const info = () => classifyLink(props.url)
  return (
    <span
      class={[
        'inline-block max-w-40 truncate rounded-full px-2 py-0.5 text-xs font-medium',
        badgeColors[info().kind],
      ]}
    >
      {info().label}
    </span>
  )
}

export function ReferenceLink(props: { url: string }) {
  return (
    <a
      href={props.url}
      target="_blank"
      rel="noopener"
      class="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm active:bg-stone-100"
    >
      <LinkBadge url={props.url} />
      <span class="text-brand-700">レシピを開く ↗</span>
    </a>
  )
}
