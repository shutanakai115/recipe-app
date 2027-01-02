import { createEffect } from 'solid-js'
import { FPS } from '~/lib/hige-bangumi'
import { reducedMotion } from '../motion'

const COLUMNS = 130
const ROWS = 280
const BLACK = 0xff0c1014
const WHITE = 0xfff0f6f8

export function Noise(props: { live: boolean }) {
  let canvas!: HTMLCanvasElement

  createEffect(
    () => props.live,
    (live) => {
      if (!live) return
      const context = canvas.getContext('2d')!
      const image = context.createImageData(COLUMNS, ROWS)
      const dots = new Uint32Array(image.data.buffer)
      const draw = () => {
        for (let i = 0; i < dots.length; i++) dots[i] = Math.random() < 0.5 ? BLACK : WHITE
        context.putImageData(image, 0, 0)
      }
      draw()
      if (reducedMotion()) return
      const timer = setInterval(draw, 1000 / FPS)
      return () => clearInterval(timer)
    },
  )

  return (
    <canvas
      ref={(el) => (canvas = el)}
      width={COLUMNS}
      height={ROWS}
      class="size-full object-cover [image-rendering:pixelated]"
    />
  )
}
