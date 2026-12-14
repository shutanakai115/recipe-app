import { createMiddleware } from '@tanstack/solid-start'
import { requireHousehold } from './session'

// 家のデータに触るサーバー関数は必ずこれを通す。handler は context.householdId で行を絞る
export const householdMiddleware = createMiddleware({ type: 'function' }).server(
  async ({ next }) => next({ context: { householdId: await requireHousehold() } }),
)
