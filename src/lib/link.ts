export type LinkKind = 'instagram-reel' | 'instagram-post' | 'cookpad' | 'youtube' | 'web'

type LinkRule = {
  kind: Exclude<LinkKind, 'web'>
  label: string
  hosts: readonly string[]
  path?: RegExp
}

// 上から順に判定し、最初に当たった行の種類にする。どれにも当たらなければ web
const registry: readonly LinkRule[] = [
  { kind: 'instagram-reel', label: 'Instagram リール', hosts: ['instagram.com'], path: /^\/reels?\// },
  { kind: 'instagram-post', label: 'Instagram 投稿', hosts: ['instagram.com'], path: /^\/p\// },
  { kind: 'cookpad', label: 'Cookpad', hosts: ['cookpad.com'] },
  { kind: 'youtube', label: 'YouTube', hosts: ['youtube.com', 'youtu.be'] },
]

const TRACKING_PARAMS = new Set(['igsh', 'igshid', 'si', 'fbclid'])

function matchesHost(hostname: string, host: string) {
  return hostname === host || hostname.endsWith(`.${host}`)
}

export type LinkInfo = { kind: LinkKind; label: string }

export function classifyLink(url: string): LinkInfo {
  const parsed = new URL(url)
  const rule = registry.find(
    (r) =>
      r.hosts.some((h) => matchesHost(parsed.hostname, h)) &&
      (!r.path || r.path.test(parsed.pathname)),
  )
  if (rule) return { kind: rule.kind, label: rule.label }
  return { kind: 'web', label: parsed.hostname.replace(/^www\./, '') }
}

export type NormalizeResult = { ok: true; url: string } | { ok: false; error: string }

export function normalizeLink(input: string): NormalizeResult {
  let parsed: URL
  try {
    parsed = new URL(input.trim())
  } catch {
    return { ok: false, error: 'URL の形になっていません' }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'http(s) のリンクだけ保存できます' }
  }
  for (const key of [...parsed.searchParams.keys()]) {
    if (key.startsWith('utm_') || TRACKING_PARAMS.has(key)) parsed.searchParams.delete(key)
  }
  return { ok: true, url: parsed.toString() }
}

// コピーした文字からリンクを取り出す。共有の文字には「料理名 by 作者 https://…」のように前に題が付くことがあり、
// それは料理名の候補として返す。リンクが無ければ null
export function linkFromText(text: string): { url: string; title: string | null } | null {
  const match = /https?:\/\/[^\s<>"「」]+/.exec(text)
  if (!match) return null
  const link = normalizeLink(match[0])
  if (!link.ok) return null
  const title = text.slice(0, match.index).replace(/\s+/g, ' ').trim()
  return { url: link.url, title: title && title.length <= 100 ? title : null }
}
