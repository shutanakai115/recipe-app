import { Show } from 'solid-js'
import { Icon } from './Icon'
import { NO_NAME } from '~/lib/dishes'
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
      <span class="flex items-center gap-1 text-brand-700">
        レシピを開く
        <Icon name="external" class="size-4" />
      </span>
    </a>
  )
}

// 料理名。名前なし(リンクだけで登録した料理)は「名前なし」とリンクの種類のバッジで出す
export function DishName(props: { name: string; url: string | null }) {
  return (
    <Show when={props.name} fallback={<NoName url={props.url} />}>
      {props.name}
    </Show>
  )
}

function NoName(props: { url: string | null }) {
  return (
    <span class="inline-flex flex-wrap items-center gap-1.5" data-no-name>
      <span class="text-stone-500">{NO_NAME}</span>
      <Show when={props.url}>{(url) => <LinkBadge url={url()} />}</Show>
    </span>
  )
}

// カードやカレンダーのマスに出す1文字。名前なしはリンクの種類の頭文字
export function dishInitial(name: string, url: string | null): string {
  if (name) return Array.from(name)[0]!
  return url ? Array.from(classifyLink(url).label)[0]! : '?'
}
