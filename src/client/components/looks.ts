export const FIELD =
  'w-full min-w-0 rounded-xl border-2 border-ink bg-surface px-3 py-2.5 text-base font-bold text-ink outline-none placeholder:font-medium placeholder:text-ink/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:text-ink/40'

export const LABEL = 'text-xs font-black text-ink'
export const SUBLABEL = 'ml-1.5 text-[11px] font-bold text-ink/60'
export const HINT = 'text-xs font-bold text-ink/60'
export const ERROR = 'text-sm font-black text-accent'
export const NOTE = 'rounded-xl border-2 border-ink bg-highlight/45 px-3 py-2 text-sm font-bold text-ink'

export const BOX = 'rounded-[14px] border-2 border-ink bg-surface'
export const LIST = `${BOX} divide-y-2 divide-ink/10 overflow-hidden`

export const TEXT_ACTION =
  'inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-black text-accent active:bg-ink/10'

export const DASHED_ACTION =
  'flex min-h-12 w-full items-center gap-1.5 rounded-xl border-2 border-dashed border-ink/55 bg-wall px-3 text-left text-sm font-black text-ink active:brightness-95 disabled:opacity-50'

export const toggleChip = (on: boolean) => [
  'flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-black',
  on ? 'border-ink bg-ink text-surface' : 'border-ink/35 bg-surface text-ink/80',
]
