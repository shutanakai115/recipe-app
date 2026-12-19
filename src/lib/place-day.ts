import { parseHomeSearch } from './calendar'

export function placeDay(pathname: string, search: Record<string, unknown>, today: string): string {
  return pathname === '/' ? parseHomeSearch(search, today).day : today
}
