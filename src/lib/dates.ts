const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土']

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value)
}

// 端末のタイムゾーンでの今日
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

// 「N日前」の基準日。SSR とブラウザで同じ値になるよう、端末ではなく日本時間で決める
export function todayInJapan(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(now)
}

export function formatDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`
}

export function daysBetween(fromIso: string, toIso: string): number {
  const ms = Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

export function agoLabel(iso: string, today: string): string {
  const days = daysBetween(iso, today)
  if (days <= 0) return '今日'
  if (days === 1) return '昨日'
  if (days < 7) return `${days}日前`
  if (days < 60) return `${Math.floor(days / 7)}週間前`
  return `${Math.floor(days / 30)}か月前`
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// 一覧のカードの「85日前」。週や月に丸めず、日数のまま出す
export function daysAgoText(iso: string, today: string): string {
  const days = daysBetween(iso, today)
  if (days <= 0) return '今日'
  if (days === 1) return '昨日'
  return `${days}日前`
}
