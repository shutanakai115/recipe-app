export type SkyBand = 'morning' | 'day' | 'evening' | 'night'

const BANDS: { from: number; band: SkyBand }[] = [
  { from: 5, band: 'morning' },
  { from: 11, band: 'day' },
  { from: 16, band: 'evening' },
  { from: 19, band: 'night' },
]

export const skyBand = (hour: number): SkyBand => BANDS.findLast((b) => hour >= b.from)?.band ?? 'night'

const dot = (x: number, y: number, r: number, color: string) =>
  `radial-gradient(circle at ${x}% ${y}%, ${color} ${r}px, transparent ${r + 0.6}px)`

export const SKIES: Record<SkyBand, string> = {
  morning: [
    dot(28, 78, 9, '#fff3c4'),
    'linear-gradient(#bfe3ee 0 62%, #e9f2df 62% 80%, #f7e2b0 80%)',
  ].join(','),
  day: [
    dot(74, 24, 8, '#fff3c4'),
    'radial-gradient(ellipse 22% 9% at 30% 38%, #fffaf0 98%, transparent)',
    'radial-gradient(ellipse 14% 7% at 40% 33%, #fffaf0 98%, transparent)',
    'linear-gradient(#7fbfe0 0 70%, #a6d3e8 70%)',
  ].join(','),
  evening: [
    'radial-gradient(circle at 74% 70%, #fff3c4 10%, transparent 10.5%)',
    'linear-gradient(#8a5a7a 0 28%, #d9583b 28% 52%, #ec8a4a 52% 74%, #f0c75a 74%)',
  ].join(','),
  night: [
    'radial-gradient(circle at 74% 22%, #26304a 9%, transparent 9.5%)',
    'radial-gradient(circle at 70% 26%, #fff3c4 9%, transparent 9.5%)',
    dot(18, 20, 1.4, '#fff3c4'),
    dot(34, 52, 1.1, '#fff3c4'),
    dot(52, 16, 1.2, '#fff3c4'),
    dot(86, 60, 1.3, '#fff3c4'),
    dot(24, 80, 1, '#fff3c4'),
    dot(60, 72, 1.1, '#fff3c4'),
    'linear-gradient(#26304a, #26304a)',
  ].join(','),
}
