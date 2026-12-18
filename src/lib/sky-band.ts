export type SkyBand = 'morning' | 'day' | 'evening' | 'night'

const BANDS: { from: number; band: SkyBand }[] = [
  { from: 5, band: 'morning' },
  { from: 11, band: 'day' },
  { from: 16, band: 'evening' },
  { from: 19, band: 'night' },
]

export const skyBand = (hour: number): SkyBand => BANDS.findLast((b) => hour >= b.from)?.band ?? 'night'
