import { Icon } from './Icon'

const HREF = '/dishes/import'

export function BulkImportLink(props: { onOpen: (to: string) => void }) {
  return (
    <a
      href={HREF}
      class="flex min-h-12 items-center gap-2 rounded-[14px] border-2 border-ink bg-highlight/45 px-3 text-sm font-black text-ink active:brightness-95"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        event.preventDefault()
        props.onOpen(HREF)
      }}
    >
      <Icon name="sparkles" class="size-4 shrink-0" />
      インスタの保存からまとめて取り込む
      <Icon name="chevronRight" class="ml-auto size-4 shrink-0" />
    </a>
  )
}
