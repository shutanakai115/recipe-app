import qrcode from 'qrcode-generator'
import { Show, createMemo, createSignal } from 'solid-js'

// QR は端末の中で作る。招待の URL を外に送らない
export function QrCode(props: { text: string; label: string }) {
  const qr = createMemo(() => {
    const code = qrcode(0, 'M')
    code.addData(props.text)
    code.make()
    const size = code.getModuleCount()
    let path = ''
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (code.isDark(row, col)) path += `M${col},${row}h1v1h-1z`
      }
    }
    return { size, path }
  })
  return (
    <svg
      role="img"
      aria-label={props.label}
      viewBox={`-2 -2 ${qr().size + 4} ${qr().size + 4}`}
      class="size-48 rounded-lg bg-white"
      shape-rendering="crispEdges"
    >
      <path d={qr().path} fill="#1c1917" />
    </svg>
  )
}

// 文字をクリップボードに写すボタン。写せたら少しのあいだ「コピーしました」にする
export function CopyButton(props: { text: string; label: string; class?: string }) {
  const [copied, setCopied] = createSignal(false)
  const [failed, setFailed] = createSignal(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.text)
      setFailed(false)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setFailed(true)
    }
  }
  return (
    <span class="inline-flex flex-col items-center">
      <button
        type="button"
        class={[
          'min-h-11 rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 active:bg-stone-100',
          props.class,
        ]}
        onClick={copy}
      >
        {copied() ? 'コピーしました' : props.label}
      </button>
      <Show when={failed()}>
        <span class="mt-1 text-xs text-stone-500">コピーできませんでした。長押しで選んでください</span>
      </Show>
    </span>
  )
}

// 招待コード。大きく出し、選んでコピーしやすいよう1行にまとめる
export function InviteCode(props: { code: string }) {
  return (
    <div class="flex flex-col items-center gap-2">
      <p
        class="select-all font-mono text-4xl font-bold tracking-[0.15em] text-stone-900 tabular-nums"
        data-invite-code
      >
        {props.code}
      </p>
      <CopyButton text={props.code} label="コードをコピー" />
    </div>
  )
}
