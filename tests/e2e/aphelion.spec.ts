import { expect, test, type Page } from '@playwright/test'
import { routes } from '../fixtures/aphelion-routes'

type Control = 'left' | 'right' | 'jump' | 'faster'
type SendControl = (control: Control, pressed: boolean) => Promise<void>

async function enterCockpit(page: Page) {
  await page.clock.install({ time: new Date('2030-01-01T12:00:00Z') })
  await page.clock.pauseAt(new Date('2030-01-01T12:01:00Z'))
  await page.goto('games/aphelion-run/')
  await expect(page.getByRole('button', { name: 'Dawn Array', exact: true })).toBeEnabled()
}

function keyboardControls(page: Page): SendControl {
  const keys = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'Space', faster: 'ArrowUp' }
  return async (control, pressed) => {
    if (pressed) await page.keyboard.down(keys[control])
    else await page.keyboard.up(keys[control])
  }
}

async function touchControls(page: Page): Promise<SendControl> {
  const client = await page.context().newCDPSession(page)
  const contacts = new Map<Control, { id: number, x: number, y: number }>()
  return async (control, pressed) => {
    if (pressed) {
      const button = page.locator(`[data-pad="${control}"]`)
      await expect(button).toBeInViewport({ ratio: 1 })
      const box = await button.boundingBox()
      if (!box) throw new Error('Missing touch target: ' + control)
      const id = control === 'left' || control === 'right' ? 1 : 2
      contacts.set(control, { id, x: box.x + box.width / 2, y: box.y + box.height / 2 })
      expect(new Set([...contacts.values()].map(point => point.id)).size).toBe(contacts.size)
      await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [...contacts.values()] })
    } else {
      const point = contacts.get(control)!
      contacts.delete(control)
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: contacts.size ? [point] : [] })
    }
  }
}

async function flyCourse(page: Page, id: keyof typeof routes, input: SendControl, touch: boolean) {
  const route = routes[id]
  const events: { time: number, control: Control, pressed: boolean }[] = []
  for (const [start, end, direction] of route.steering) {
    const control = direction < 0 ? 'left' : 'right'
    events.push({ time: start, control, pressed: true }, { time: end, control, pressed: false })
  }
  for (const time of route.jumps) {
    events.push({ time, control: 'jump', pressed: true }, { time: time + 4, control: 'jump', pressed: false })
  }
  for (const [start, end] of route.accelerate ?? []) {
    // Holding Up for 15 ticks adds 2 m/s, the same as one touch throttle tap.
    if (touch) {
      for (let tick = start + 7; tick < end; tick += 15) {
        events.push({ time: tick, control: 'faster', pressed: true }, { time: tick + 1, control: 'faster', pressed: false })
      }
    } else {
      events.push({ time: start, control: 'faster', pressed: true }, { time: end, control: 'faster', pressed: false })
    }
  }
  let elapsed = 0
  for (const event of events.sort((a, b) => a.time - b.time)) {
    const next = Math.round(event.time * 1000 / 60)
    if (next > elapsed) await page.clock.runFor(next - elapsed)
    await input(event.control, event.pressed)
    elapsed = next
  }
  await page.clock.runFor(Math.round((route.finishTick + 12) * 1000 / 60) - elapsed)
  await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'finished')
}

async function completeCup(page: Page, touch: boolean) {
  await enterCockpit(page)
  await expect(page.getByRole('button', { name: 'Iceglass Relay', exact: true })).toBeDisabled()
  const launch = async (name: string) => {
    const button = page.getByRole('button', { name, exact: true })
    if (touch) await button.tap({ force: true })
    else await button.click({ force: true })
  }
  await launch('Launch course')
  const send = touch ? await touchControls(page) : keyboardControls(page)
  const clearTimes: Record<string, string> = {}
  for (const [id, title] of [
    ['dawn', 'Dawn Array'], ['iceglass', 'Iceglass Relay'], ['ember', 'Ember Foundry'],
    ['aurora', 'Aurora Switchyard'], ['perihelion', 'Perihelion Gauntlet'],
  ] as const) {
    if (id !== 'dawn') await launch('Next course')
    await flyCourse(page, id, send, touch)
    await expect(page.locator('#result-course')).toHaveText(title)
    const elapsed = await page.locator('#clock').innerText()
    expect(elapsed).toMatch(/^\d+:\d{2}\.\d{2}$/)
    clearTimes[title] = elapsed
  }
  await expect(page.getByRole('heading', { name: 'Cup complete' })).toBeVisible()
  return clearTimes
}

test('a keyboard pilot finishes all five courses and retains best times after reload', async ({ page }) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 960, height: 640 })
  const clearTimes = await completeCup(page, false)
  await page.reload()
  // Dawn and Iceglass can finish at the same time. Select them between different records.
  for (const title of ['Ember Foundry', 'Dawn Array', 'Aurora Switchyard', 'Iceglass Relay', 'Perihelion Gauntlet']) {
    const course = page.getByRole('button', { name: title, exact: true })
    await expect(course).toBeEnabled()
    await course.click({ force: true })
    await expect(course).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('#course-best')).toHaveText(clearTimes[title])
  }
})

test.describe('375px flight deck', () => {
  test.use({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true })
  for (const keys of [
    { layout: 'Arrow', faster: 'ArrowUp', slower: 'ArrowDown', right: 'ArrowRight', activate: 'Space' },
    { layout: 'WASD', faster: 'w', slower: 's', right: 'd', activate: 'Enter' },
  ]) {
    test(`${keys.layout} controls work while a flight pad is focused`, async ({ page }) => {
      await enterCockpit(page)
      await page.getByRole('button', { name: 'Launch course' }).tap({ force: true })
      await page.keyboard.press('Tab')
      const pad = page.getByRole('button', { name: 'Steer left' })
      await expect(pad).toBeFocused()

      await page.keyboard.down(keys.right)
      await page.keyboard.down(keys.faster)
      await page.clock.runFor(300)
      await page.keyboard.up(keys.faster)
      expect(Number(await page.locator('#speed').textContent())).toBeGreaterThan(20)
      await page.keyboard.down(keys.slower)
      await page.clock.runFor(300)
      await page.keyboard.up(keys.slower)
      await page.keyboard.up(keys.right)
      await expect(page.locator('#speed')).toHaveText('20')
      await expect(pad).toBeFocused()

      // Jump the first gap. The barrier beyond it requires the steering input above.
      await page.clock.runFor(2200)
      await page.getByRole('button', { name: 'Jump', exact: true }).press(keys.activate)
      await page.clock.runFor(4000)
      await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'running')
      expect(parseInt(await page.locator('#progress').innerText(), 10)).toBeGreaterThan(26)
    })
  }

  test('click-only steering clears the first Dawn Array barrier', async ({ page }) => {
    await enterCockpit(page)
    await page.getByRole('button', { name: 'Launch course' }).tap({ force: true })
    const right = page.getByRole('button', { name: 'Steer right' })
    // Each keyboard activation of the pad has no pointerdown or held direction.
    for (let i = 0; i < 24; i++) {
      await right.press('Enter')
      await page.clock.runFor(32)
    }
    await page.clock.runFor(2800 - 24 * 32)
    await page.getByRole('button', { name: 'Jump', exact: true }).press('Enter')
    await page.clock.runFor(4000)
    await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'running')
    expect(parseInt(await page.locator('#progress').innerText(), 10)).toBeGreaterThan(26)
  })

  test('a two-finger pilot completes the cup and can replay with storage denied', async ({ page }) => {
    test.setTimeout(180_000)
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Unavailable', 'SecurityError') } })
    })
    await completeCup(page, true)
    await page.getByRole('button', { name: 'Replay', exact: true }).tap({ force: true })
    await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'running')
    await expect(page.locator('#fuel')).toHaveText('100%')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  })
})

test.describe('short landscape touchscreen', () => {
  test.use({ viewport: { width: 667, height: 375 }, isMobile: true, hasTouch: true })
  test('speed, sound and the pause menu stay within reach', async ({ page }) => {
    await enterCockpit(page)
    await page.getByRole('button', { name: 'Launch course' }).tap({ force: true })
    const faster = page.getByRole('button', { name: 'Increase speed' })
    await expect(faster).toBeInViewport({ ratio: 1 })
    await faster.tap({ force: true })
    await page.clock.runFor(200)
    expect(Number(await page.locator('#speed').textContent())).toBeGreaterThan(20)
    const mute = page.getByRole('button', { name: 'Mute sound', exact: true })
    await expect(mute).toBeInViewport({ ratio: 1 })
    await mute.tap({ force: true })
    await expect(page.getByRole('button', { name: 'Unmute sound' })).toBeVisible()
    await page.getByRole('button', { name: 'Pause', exact: true }).tap({ force: true })
    const library = page.getByRole('link', { name: 'Library' })
    await expect(library).toBeInViewport({ ratio: 1 })
    await library.tap({ force: true })
    await expect(page).toHaveTitle(/Orbit Arcade/)
  })
})

test('Space activates focused flight buttons and jumps after a pointer mute', async ({ page }) => {
  await enterCockpit(page)
  await page.getByRole('button', { name: 'Launch course' }).click({ force: true })
  await page.getByRole('button', { name: 'Pause', exact: true }).press('Space')
  await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'paused')
  await page.getByRole('button', { name: 'Resume', exact: true }).press('Space')
  const mute = page.locator('#mute')
  await mute.press('Space')
  await expect(mute).toHaveAccessibleName('Unmute sound')
  await expect(mute).toBeFocused()
  await mute.press('Space')
  await expect(mute).toHaveAccessibleName('Mute sound')
  await page.clock.runFor(2800)
  await mute.click({ force: true })
  await expect(page.locator('#flight-scene')).toBeFocused()
  await page.keyboard.press('Space')
  await page.clock.runFor(1800)
  await expect(mute).toHaveAccessibleName('Unmute sound')
  await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'running')
})

test('throttle holds, pause freezes instruments, and a crash can be retried immediately', async ({ page }) => {
  await enterCockpit(page)
  await page.getByRole('button', { name: 'Launch course' }).click({ force: true })
  await page.keyboard.down('ArrowUp')
  await page.clock.runFor(450)
  await page.keyboard.up('ArrowUp')
  const speed = await page.locator('#speed').textContent()
  expect(Number(speed)).toBeGreaterThan(20)
  await page.clock.runFor(450)
  await expect(page.locator('#speed')).toHaveText(speed!)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  const instruments = page.locator('#clock, #fuel, #oxygen, #progress')
  const paused = await instruments.allTextContents()
  await page.clock.runFor(2400)
  expect(await instruments.allTextContents()).toEqual(paused)
  await expect(page.getByRole('link', { name: 'Library' })).toBeVisible()
  await page.getByRole('button', { name: 'Resume', exact: true }).click({ force: true })
  await page.clock.runFor(6500)
  await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'crashed')
  await page.keyboard.press('r')
  await expect(page.locator('#cockpit')).toHaveAttribute('data-state', 'running')
  await expect(page.locator('#progress')).toHaveText('0%')
})

test('an older tab saving a three-course cup preserves expert records on reload', async ({ page, context }) => {
  const legacyTab = await context.newPage()
  await legacyTab.goto('./')
  const legacyKey = 'aphelion-run.best-times.v1'
  await legacyTab.evaluate(key => localStorage.setItem(key, JSON.stringify({
    dawn: 24.1, iceglass: 24.5, ember: 25.3, aurora: 28.7, perihelion: 27.4,
  })), legacyKey)
  await page.goto('games/aphelion-run/')
  const finale = page.getByRole('button', { name: 'Perihelion Gauntlet', exact: true })
  await expect(finale).toBeEnabled()

  await legacyTab.evaluate(key => localStorage.setItem(key, JSON.stringify({
    dawn: 25, iceglass: 24.5, ember: 25.1,
  })), legacyKey)
  await page.reload()
  await expect(finale).toBeEnabled()
  for (const [name, best] of [
    ['Dawn Array', '0:24.10'], ['Iceglass Relay', '0:24.50'], ['Ember Foundry', '0:25.10'],
    ['Aurora Switchyard', '0:28.70'], ['Perihelion Gauntlet', '0:27.40'],
  ]) {
    await page.getByRole('button', { name, exact: true }).click()
    await expect(page.locator('#course-best')).toHaveText(best)
  }
})
