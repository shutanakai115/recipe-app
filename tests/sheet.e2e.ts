import { test } from '@e2e-dev/web'
import { expect } from 'e2e'

test('シートは「閉じる」でも、下に引いても閉じる', { session: 'owner' }, async ({ app, screen }) => {
  await app.open('/')
  const sheet = screen.getByRole('dialog', /の献立に追加$/)

  await screen.getByRole('main').getByRole('button', /献立に追加/).tap()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', '閉じる').tap()
  await expect(sheet).toBeHidden()

  await screen.getByRole('main').getByRole('button', /献立に追加/).tap()
  await expect(sheet).toBeVisible()
  await sheet.getByRole('heading', /の献立に追加$/).dragTo(sheet.getByRole('heading', '全部の料理'))
  await expect(sheet).toBeHidden()
})

test('月のカレンダーで空いている日を押すと、その日の献立に追加のシートが開く', { session: 'owner' }, async ({ app, screen }) => {
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  const month = next.getMonth() + 1
  await app.open(`/?view=month&day=${next.getFullYear()}-${String(month).padStart(2, '0')}-01`)
  await screen.getByRole('gridcell', new RegExp(`^${month}/28\\(.\\)$`)).tap()
  await expect(screen.getByRole('dialog', new RegExp(`^${month}/28\\(.\\)の献立に追加$`))).toBeVisible()
})

const KEYBOARD_HEIGHT = 336

function fakeKeyboard() {
  let keyboard = 0
  const viewport = new EventTarget()
  const reads: Record<string, () => number> = {
    width: () => window.innerWidth,
    height: () => window.innerHeight - keyboard,
    offsetTop: () => 0,
    offsetLeft: () => 0,
    pageTop: () => window.scrollY,
    pageLeft: () => window.scrollX,
    scale: () => 1,
  }
  for (const [name, read] of Object.entries(reads)) {
    Object.defineProperty(viewport, name, { get: read })
  }
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport })
  const drawn = window.document.createElement('div')
  drawn.style.cssText = 'position:fixed;inset:auto 0 0 0;z-index:2147483647;pointer-events:none;background:#9ca3afcc'
  Object.defineProperty(window, 'showKeyboard', {
    value: (height: number) => {
      keyboard = height
      drawn.style.height = `${height}px`
      window.document.body.appendChild(drawn)
      viewport.dispatchEvent(new Event('resize'))
    },
  })
}

function visibleAboveKeyboard(labels: string[]) {
  const top = window.visualViewport?.offsetTop ?? 0
  const bottom = top + (window.visualViewport?.height ?? innerHeight)
  const nodes = [...document.querySelectorAll<HTMLElement>('[role="dialog"] :is([aria-label], button, h2)')]
  const sheet = nodes.find((node) => node.textContent?.trim() === labels[0])?.closest<HTMLElement>('[role="dialog"]')
  const found = labels.map((label) =>
    label === labels[0] ? sheet : nodes.find((node) => node.getAttribute('aria-label') === label || node.textContent?.trim() === label),
  )
  return labels.map((label, i) => {
    const rect = found[i]?.getBoundingClientRect()
    if (!rect) return `${label}: missing`
    return rect.top >= top && rect.bottom <= bottom
      ? `${label}: visible`
      : `${label}: ${Math.round(rect.top)}..${Math.round(rect.bottom)} outside ${top}..${bottom}`
  })
}

test('キーボードが出ても、シートで入力中の欄と次に押すボタンが見えている', { session: 'owner' }, async ({ app, screen, browser }) => {
  const showKeyboard = (height: number) =>
    browser.evaluate((h: number) => {
      ;(window as unknown as { showKeyboard: (h: number) => void }).showKeyboard(h)
      return null
    }, height)
  await browser.addInitScript(fakeKeyboard)
  await app.open('/dishes')
  await screen.getByRole('navigation').getByRole('button', '献立に追加').tap()
  const sheet = screen.getByRole('dialog', '献立に追加')
  await expect(sheet).toBeVisible()

  await sheet.getByRole('searchbox', '料理をさがす').tap()
  await showKeyboard(KEYBOARD_HEIGHT)
  await sheet.getByRole('searchbox', '料理をさがす').fill('試しの鍋')
  const addNew = '「試しの鍋」を新しい料理として追加'
  await expect
    .poll(() => browser.evaluate(visibleAboveKeyboard, ['献立に追加', '料理をさがす', addNew]))
    .toEqual(['献立に追加: visible', '料理をさがす: visible', `${addNew}: visible`])
  await app.screenshot('keyboard-add-to-plan-search')

  await showKeyboard(0)
  await sheet.getByRole('button', '閉じる').tap()
  await expect(sheet).toBeHidden()
  await app.open('/dishes/new')
  await screen.getByRole('button', 'レシピの材料をまとめて貼って読み取る').tap()
  const read = screen.getByRole('dialog', '材料をまとめて読み取る')
  await read.getByRole('textbox', '読み取る文').tap()
  await showKeyboard(KEYBOARD_HEIGHT)
  await read.getByRole('textbox', '読み取る文').fill('豚バラ肉 200g')
  await expect
    .poll(() => browser.evaluate(visibleAboveKeyboard, ['材料をまとめて読み取る', '読み取る文', 'AI で読み取る']))
    .toEqual(['材料をまとめて読み取る: visible', '読み取る文: visible', 'AI で読み取る: visible'])
  await app.screenshot('keyboard-ingredient-read')
})
