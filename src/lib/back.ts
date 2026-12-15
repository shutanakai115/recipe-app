export function appEntryDepth(saved: number | null, now: number): number {
  return saved === null || Number.isNaN(saved) ? now : Math.min(saved, now)
}

export const canGoBack = (now: number, entry: number) => now > entry
