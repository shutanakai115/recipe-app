import { useNavigate, useSearchParams } from '@solidjs/router'
import { onSettled } from 'solid-js'
import { isIsoDate } from '~/lib/dates'
import { getPlan } from '../api'

const dayHref = (day: unknown, view?: 'month') => {
  const query = new URLSearchParams()
  if (isIsoDate(day)) query.set('day', day)
  if (view) query.set('view', view)
  const text = query.toString()
  return text ? `/?${text}` : '/'
}

// 前の版の URL。共有から来た /record?url= は料理の登録へ、予定や日付の付いたものはトップのその日へ向ける
export function RecordRedirect() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  onSettled(() => {
    if (typeof params.url === 'string' && params.url) {
      navigate(`/dishes/new?${new URLSearchParams({ url: params.url })}`, { replace: true })
    } else if (typeof params.plan === 'string' && params.plan) {
      getPlan(params.plan)
        .then((r) => navigate(dayHref(r.plan.plannedOn), { replace: true }))
        .catch(() => navigate('/', { replace: true }))
    } else {
      navigate(dayHref(params.date), { replace: true })
    }
  })
  return <p class="p-6 text-center text-sm text-stone-400">開いています…</p>
}

// /plan(2週間の献立)と /days(カレンダー)はトップにまとめた
export function PlanRedirect() {
  const navigate = useNavigate()
  onSettled(() => navigate('/', { replace: true }))
  return null
}

export function DaysRedirect() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  onSettled(() => navigate(dayHref(params.day, 'month'), { replace: true }))
  return null
}

// 前の版の「買い物リストを作る」。買い物リストは献立から自動でできるようになったので、買い物リストへ向ける
export function ShoppingNewRedirect() {
  const navigate = useNavigate()
  onSettled(() => navigate('/shopping', { replace: true }))
  return null
}
