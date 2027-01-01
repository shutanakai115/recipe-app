import type { JSX } from '@solidjs/web'
import { type Accessor, Errored, Loading, Show, createMemo } from 'solid-js'
import { metForm } from '~/lib/chef-scenes'
import { type Sprite, spriteOf } from '~/lib/chef-show'
import { getChef } from '../api'

type MetChefProps = { unmet: JSX.Element; children: (sprite: Accessor<Sprite>) => JSX.Element }

function Shown(props: MetChefProps) {
  const chef = createMemo(() => getChef())
  const sprite = () => {
    const form = metForm(chef().scenes, chef().form)
    return form && spriteOf(form)
  }
  return (
    <Show when={sprite()} fallback={props.unmet}>
      {(shown) => props.children(shown)}
    </Show>
  )
}

export function MetChef(props: MetChefProps) {
  return (
    <Errored fallback={props.unmet}>
      <Loading fallback={props.unmet}>
        <Shown unmet={props.unmet}>{props.children}</Shown>
      </Loading>
    </Errored>
  )
}
