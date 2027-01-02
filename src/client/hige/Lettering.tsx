import { For, Show } from 'solid-js'
import { type Broadcast, type Caption, PROGRAM_NAME, type Shown } from '~/lib/hige-bangumi'

const [HELLO, KITCHEN] = PROGRAM_NAME.split(/(?<=！)/)

export function Lettering(props: { broadcast: Broadcast; shown: Shown }) {
  return (
    <>
      <p class="episode-label">
        {`第${props.broadcast.episode}回　${props.broadcast.rerun ? '再放送' : '生放送'}`}
      </p>
      <Show when={props.shown.title}>
        <ProgramLogo />
      </Show>
      <Show when={props.shown.caption}>
        {(caption) => (
          <Show when={props.shown.scene.kind === 'letter'} fallback={<CaptionText caption={caption()} />}>
            <LetterCard letter={caption()} />
          </Show>
        )}
      </Show>
      <Show when={props.shown.subtitle}>{(line) => <p class="subtitle">{line()}</p>}</Show>
    </>
  )
}

function ProgramLogo() {
  return (
    <h1 class="program-logo" aria-label={PROGRAM_NAME}>
      <span class="program-logo-hello">
        {HELLO}
        <svg viewBox="-46 -10 92 24" class="overflow-visible">
          <path
            d="M0-3C-7-12-20-11-27-3-32 3-40 3-43-4-46 8-33 14-22 11-12 9-5 6 0 1 5 6 12 9 22 11 33 14 46 8 43-4 40 3 32 3 27-3 20-11 7-12 0-3Z"
            fill="currentColor"
            stroke="#5a2114"
            stroke-width="7"
            style={{ 'paint-order': 'stroke' }}
          />
        </svg>
      </span>
      {KITCHEN}
    </h1>
  )
}

function CaptionText(props: { caption: Caption }) {
  return (
    <div class="caption">
      <p class="caption-tab">{props.caption.tab}</p>
      <For each={props.caption.lines}>
        {(line) => <p class={props.caption.lines.length > 1 ? 'caption-line-small' : 'caption-line'}>{line}</p>}
      </For>
    </div>
  )
}

function LetterCard(props: { letter: Caption }) {
  return (
    <div class="letter-card">
      <p class="letter-tab">{props.letter.tab}</p>
      <For each={props.letter.lines}>{(line) => <p>{line}</p>}</For>
      <span aria-hidden="true" class="letter-stamp" />
    </div>
  )
}
