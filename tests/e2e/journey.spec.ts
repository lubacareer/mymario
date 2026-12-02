import { expect, test, type Page } from '@playwright/test'
import { carnivalFinishTick, carnivalInputTrace } from '../fixtures/carnival-route'
import { expansionRoutes } from '../fixtures/bellwind-expansion'

async function startDelivery(page: Page, hero: 'Nia' | 'Finn', touch = false) {
  await page.clock.install({ time: new Date('2030-01-01T12:00:00Z') })
  await page.clock.pauseAt(new Date('2030-01-01T12:01:00Z'))
  await page.goto('games/bellwind-post/')
  await expect(page.getByRole('button', { name: 'Cloud Carnival', exact: true })).toBeDisabled()
  for (const name of [new RegExp(hero, 'i'), /start delivery/i]) {
    const button = page.getByRole('button', { name })
    if (touch) await button.tap({ force: true })
    else await button.click({ force: true })
  }
  await expect(page.locator('#stage')).toBeVisible()
  await expect(page.locator('#lives')).toContainText('3')
}

type Control = 'left' | 'right' | 'jump'
type SendControl = (control: Control, held: boolean) => Promise<void>
interface Journey {
  trace: typeof carnivalInputTrace
  finishTick: number
}

async function flyRoute(page: Page, route: Journey, send: SendControl) {
  let elapsed = 0
  let direction = 0
  let jumping = false
  const release = { tick: route.finishTick + 12, direction: 0, jump: false }
  for (const input of [...route.trace, release]) {
    const time = Math.round(input.tick * 1000 / 60)
    if (time > elapsed) await page.clock.runFor(time - elapsed)
    elapsed = time
    if (direction !== input.direction) {
      if (direction) await send(direction < 0 ? 'left' : 'right', false)
      direction = input.direction
      if (direction) await send(direction < 0 ? 'left' : 'right', true)
    }
    if (jumping !== input.jump) {
      jumping = input.jump
      await send('jump', jumping)
    }
  }
  await expect(page.locator('#overlay-title')).toBeVisible()
  await expect(page.locator('#stamps')).toHaveText('12')
  await expect(page.locator('#lives')).toHaveText('3')
}

async function finishCampaign(page: Page, send: SendControl, touch = false) {
  const press = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true })
    if (touch) await button.tap({ force: true })
    else await button.click({ force: true })
  }
  await flyRoute(page, expansionRoutes.morning, send)
  await expect(page.getByRole('heading', { name: 'Delivery complete!' })).toBeVisible()
  if (!touch) {
    await page.route('**/art/carnival/bandstand.webp', route => route.abort(), { times: 1 })
    await press('Continue to Cloud Carnival')
    await expect(page.getByRole('alert')).toContainText('Cloud Carnival')
    await expect(page.getByRole('heading', { name: 'Delivery complete!' })).toBeVisible()
  }

  const routes = [
    { name: 'Cloud Carnival', won: 'Parade mail delivered!', flight: { trace: carnivalInputTrace, finishTick: carnivalFinishTick } },
    { name: 'Galeglass Viaduct', won: 'Bridge mail delivered!', flight: expansionRoutes.viaduct },
    { name: 'Midnight Clocktower', won: 'Midnight mail delivered!', flight: expansionRoutes.clocktower },
  ]
  for (const { name, won, flight } of routes) {
    await press('Continue to ' + name)
    await expect(page.locator('#route-name')).toHaveText(name)
    await expect(page.locator('#stamps')).toHaveText('0')
    await expect(page.locator('#objective')).toBeVisible()
    if (name === 'Cloud Carnival') {
      await expect(page.locator('#seals')).toHaveText('0')
      if (touch) {
        await press('Mute sound')
        await expect(page.getByRole('button', { name: 'Enable sound' })).toBeVisible()
      } else {
        await page.keyboard.press('Escape')
        await expect(page.getByRole('heading', { name: 'Delivery paused' })).toBeVisible()
        await page.clock.runFor(1500)
        await press('Resume delivery')
      }
    }
    await flyRoute(page, flight, send)
    await expect(page.getByRole('heading', { name: won })).toBeVisible()
    if (name === 'Cloud Carnival') await expect(page.locator('#seals')).toHaveText('3')
  }
  await expect(page.locator('#next-route')).toBeHidden()
  expect(await page.evaluate(() => [window.scrollX, window.scrollY])).toEqual([0, 0])
  await press('Choose courier')
  const last = page.getByRole('button', { name: 'Midnight Clocktower', exact: true })
  await expect(last).toBeEnabled()
  await page.reload()
  if (touch) await expect(last).toBeDisabled()
  else await expect(last).toBeEnabled()
}

test('Nia collects every stamp by keyboard and the finale retries a failed Clocktower ticket save', async ({ page }) => {
  test.setTimeout(240_000)
  await startDelivery(page, 'Nia')
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'bellwind-post.midnight-clocktower.v1') {
        Storage.prototype.setItem = write
        throw new DOMException('Temporary storage failure', 'QuotaExceededError')
      }
      write.call(this, key, value)
    }
  })
  const keys = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'Space' }
  await finishCampaign(page, async (control, held) => {
    if (held) await page.keyboard.down(keys[control])
    else await page.keyboard.up(keys[control])
  })
})

test('three falls lead to game over and a clean retry', async ({ page }) => {
  await startDelivery(page, 'Nia')
  // Walking straight off the first island is enough to lose all three lives.
  for (const lives of [2, 1, 0]) {
    await page.keyboard.down('ArrowRight')
    await page.clock.runFor(3_200)
    await page.keyboard.up('ArrowRight')
    await expect(page.locator('#lives')).toHaveText(String(lives))
  }
  await expect(page.getByRole('heading', { name: /out of lives/i })).toBeVisible()
  await page.getByRole('button', { name: /try again/i }).click({ force: true })
  await expect(page.locator('#lives')).toContainText('3')
  await expect(page.locator('#stamps')).toHaveText(/^\s*0(?:\s*\/\s*12)?\s*$/)
})

test.describe('375px touchscreen', () => {
  test.use({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true })

  test('Finn completes all four deliveries with two fingers and storage blocked', async ({ page, context }) => {
    test.setTimeout(240_000)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Unavailable', 'SecurityError') } })
    })
    await startDelivery(page, 'Finn', true)
    const client = await context.newCDPSession(page)
    const contacts = new Map<Control, { id: number; x: number; y: number }>()
    await finishCampaign(page, async (control, held) => {
      if (held) {
        const button = page.locator('#' + control)
        await expect(button).toBeInViewport()
        const rect = await button.boundingBox()
        if (!rect) throw new Error('Missing touch control: ' + control)
        contacts.set(control, { id: control === 'jump' ? 2 : 1, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 })
        expect(contacts.size).toBeLessThanOrEqual(2)
        await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...contacts.values()] })
      } else {
        const released = contacts.get(control)!
        contacts.delete(control)
        await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: contacts.size ? [released] : [] })
        for (const remaining of contacts.keys()) {
          if (await page.locator('#overlay').isHidden()) await expect(page.locator('#' + remaining)).toHaveAttribute('data-held', 'true')
        }
      }
    }, true)
  })
})
