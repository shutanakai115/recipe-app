import type { JSX } from '@solidjs/web'
import { Button as BaseButton, type ButtonProps as BaseButtonProps } from '@ui-sdk/solid/button'
import { omit } from 'solid-js'

export type ButtonVariant = 'primary' | 'secondary' | 'accent' | 'dashed'
export type ButtonSize = 'lg' | 'md' | 'chip'

const looks: Record<ButtonVariant, string> = {
  primary: 'border-ink bg-accent text-surface shadow-hard',
  secondary: 'border-ink bg-surface text-ink',
  accent: 'border-ink bg-highlight text-ink shadow-hard-sm',
  dashed: 'border-dashed border-ink/55 text-ink',
}

const sizes: Record<Exclude<ButtonSize, 'chip'>, string> = {
  lg: 'min-h-12 border-[2.5px] px-5 text-base',
  md: 'min-h-11 border-[2.5px] px-4 text-sm',
}

type ButtonProps = Omit<BaseButtonProps, 'class' | 'children'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  class?: JSX.ClassValue
  children: JSX.Element
}

export function Button(props: ButtonProps) {
  const rest = omit(props, 'variant', 'size', 'class', 'children')
  const look = () => looks[props.variant ?? 'secondary']
  const pill = 'inline-flex items-center justify-center gap-1 rounded-full font-black'
  return (
    <BaseButton
      {...rest}
      class={
        props.size === 'chip'
          ? ['group flex min-h-11 shrink-0 items-center', props.class]
          : [pill, sizes[props.size ?? 'md'], look(), 'active:brightness-95 disabled:opacity-50', props.class]
      }
    >
      {props.size === 'chip' ? (
        <span
          class={[
            pill,
            'border-2 px-2.5 py-1 text-xs leading-4 group-active:brightness-95 group-disabled:opacity-50',
            look(),
          ]}
        >
          {props.children}
        </span>
      ) : (
        props.children
      )}
    </BaseButton>
  )
}
