import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { type Broadcast, FPS, type Scene, broadcasts } from '../src/lib/hige-bangumi.ts'

type Cut = { clip: string; from?: number }

const CUTS: Record<number, readonly (Cut | null)[]> = {
  55: [{ clip: '55-opening' }, { clip: 'vinegar' }, { clip: 'sugar' }, { clip: '55-finished' }, { clip: '55-opening' }, { clip: '55-closing' }],
  56: [{ clip: '56-opening' }, { clip: '56-salt' }, { clip: 'vinegar' }, { clip: '56-finished' }, { clip: '56-opening' }, { clip: '56-closing' }],
  57: [{ clip: '57-opening' }, { clip: 'sugar' }, { clip: '57-soy' }, { clip: '57-finished' }, { clip: '57-opening' }, { clip: '57-closing' }],
  58: [
    { clip: '58-opening' },
    { clip: '58-sugar', from: 0.4 },
    null,
    { clip: '58-stir', from: 0.3 },
    { clip: '58-finished', from: 0.4 },
    { clip: '58-opening' },
    { clip: '58-closing' },
  ],
}

const SIZE = '540:958'
const LOOK = [
  'scale=430:-2:flags=area',
  `scale=${SIZE}:flags=bicubic`,
  'format=yuv420p',
  'gblur=sigma=4:sigmaV=1:planes=6',
  'chromashift=cbh=3:crh=2',
  'unsharp=7:7:0.9:7:7:0',
  `lutrgb=r='(12+232*pow(val/255,1.2))*1.05':g='12+232*pow(val/255,1.2)':b='(12+232*pow(val/255,1.2))*0.9'`,
  'noise=alls=5:allf=t',
].join(',')

function sceneGraph(scene: Scene, cut: Cut | null, input: number, i: number): string[] {
  const seconds = scene.frames / FPS
  if (cut === null) {
    return [
      `color=c=black:s=${SIZE.replace(':', 'x')}:r=${FPS}:d=${seconds},setsar=1,format=yuv420p[v${i}]`,
      `anoisesrc=c=white:r=48000:a=0.13:d=${seconds},highpass=f=300,lowpass=f=8000,aformat=channel_layouts=mono[a${i}]`,
    ]
  }
  const from = cut.from ?? 0
  const letter = scene.kind === 'letter'
  return [
    `[${input}:v]trim=start=${from},setpts=PTS-STARTPTS,fps=${FPS},tpad=stop_mode=clone:stop=${scene.frames},trim=end_frame=${scene.frames},setpts=PTS-STARTPTS,${letter ? 'gblur=sigma=18,eq=brightness=-0.12,' : ''}${LOOK},setsar=1,format=yuv420p[v${i}]`,
    `[${input}:a]atrim=start=${from},asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=mono,highpass=f=220,lowpass=f=5800,equalizer=f=1800:t=q:w=1:g=3,volume=${letter ? 0 : 1.4},apad=whole_dur=${seconds},atrim=0:${seconds},afade=t=in:d=0.04,afade=t=out:st=${seconds - 0.1}:d=0.1[a${i}]`,
  ]
}

function silentSpans(broadcast: Broadcast): string {
  let frame = 0
  const spans: string[] = []
  for (const scene of broadcast.scenes) {
    if (scene.kind === 'static') spans.push(`between(t,${frame / FPS},${(frame + scene.frames) / FPS})`)
    frame += scene.frames
  }
  return spans.join('+') || '0'
}

function build(broadcast: Broadcast, source: string, target: string) {
  const cuts = CUTS[broadcast.episode]
  if (cuts?.length !== broadcast.scenes.length) throw new Error(`episode ${broadcast.episode}: cuts do not match scenes`)
  const total = broadcast.scenes.reduce((sum, scene) => sum + scene.frames, 0) / FPS
  const inputs = [join(source, 'music.wav')]
  const graph = broadcast.scenes.flatMap((scene, i) => {
    const cut = cuts[i]!
    if (cut) inputs.push(join(source, `${cut.clip}.mp4`))
    return sceneGraph(scene, cut, inputs.length - 1, i)
  })
  graph.push(
    `${broadcast.scenes.map((_, i) => `[v${i}][a${i}]`).join('')}concat=n=${broadcast.scenes.length}:v=1:a=1[v][said]`,
    '[said]asplit[voice][key]',
    `[0:a]atrim=0:${total},highpass=f=250,lowpass=f=4000,vibrato=f=0.9:d=0.09,volume=-7dB,volume='if(${silentSpans(broadcast)},0,1)':eval=frame,afade=t=out:st=${total - 1.3}:d=1.3[tune]`,
    '[tune][key]sidechaincompress=threshold=0.03:ratio=5:attack=40:release=450[music]',
    `[voice][music]amix=inputs=2:normalize=0:duration=first,alimiter=limit=0.7:level=0,atrim=0:${total}[a]`,
  )
  execFileSync(
    'ffmpeg',
    [
      ...['-v', 'error', '-y'],
      ...inputs.flatMap((file) => ['-i', file]),
      ...['-filter_complex', graph.join(';'), '-map', '[v]', '-map', '[a]'],
      ...['-c:v', 'libx264', '-profile:v', 'high', '-crf', '27', '-preset', 'veryslow', '-g', '24', '-pix_fmt', 'yuv420p'],
      ...['-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', join(target, `${broadcast.episode}.mp4`)],
    ],
    { stdio: 'inherit' },
  )
}

const source = process.argv[2]
if (!source) throw new Error('usage: node scripts/hige-films.ts <folder with the clips and music.wav>')
for (const broadcast of broadcasts()) build(broadcast, source, join(import.meta.dirname, '../src/client/hige/films'))
