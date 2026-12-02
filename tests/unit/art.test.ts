import { existsSync } from 'node:fs'
import { afterEach, expect, it, vi } from 'vitest'
import { loadGraphics } from '../../src/graphics'
import { courierFrame } from '../../src/scene-layout'
import { drawDistrictDeck } from '../../src/district-scene'
import { deckAt, type ClockLedge, type Skiff } from '../../src/game/decks'

afterEach(() => vi.unstubAllGlobals())

it('loads the bundled post office as part of the playable scene', async () => {
  vi.stubGlobal('Image', class {
    src = ''
    async decode() {
      expect(existsSync('public' + new URL(this.src, 'http://localhost').pathname)).toBe(true)
    }
  })
  const graphics = await loadGraphics()
  expect(graphics['post-office']?.src).toMatch(/\/art\/post-office\.webp$/)
})

it('loads carnival props and shared sprites only when the carnival route is opened', async () => {
  const requests: string[] = []
  vi.stubGlobal('Image', class {
    src = ''
    async decode() { requests.push(new URL(this.src, 'http://localhost').pathname) }
  })
  await loadGraphics()
  expect(requests.some(path => path.includes('/carnival/'))).toBe(false)
  requests.length = 0
  await loadGraphics('carnival')
  expect(requests).toEqual(expect.arrayContaining([
    '/art/carnival/sky.webp', '/art/carnival/bandstand.webp', '/art/carnival/kite-booth.webp',
    '/art/carnival/grandstand.webp', '/art/carnival/float.webp', '/art/carnival/crowd.webp',
    '/art/carnival/arch.webp', '/art/nia.webp', '/art/finn.webp', '/art/stamp.webp',
  ]))
  expect(requests).not.toContain('/art/sky.webp')
  expect(requests).not.toContain('/art/windmill.webp')
  for (const path of requests) expect(existsSync('public' + path), path).toBe(true)
})

it.each(['viaduct', 'clocktower'] as const)('loads only the illustrated district for %s', async routeId => {
  const requests: string[] = []
  vi.stubGlobal('Image', class {
    src = ''
    async decode() { requests.push(new URL(this.src, 'http://localhost').pathname) }
  })
  const artwork = await loadGraphics(routeId)
  const districtFiles = ['sky', 'landmark', 'island', 'deck'].map(file => `/art/${routeId}/${file}.webp`)
  const sprites = ['nia', 'finn', 'bell', 'stamp', 'beetle'].map(file => `/art/${file}.webp`)
  expect(requests.sort()).toEqual([...districtFiles, ...sprites].sort())
  expect(artwork.sky.src).toContain(`/art/${routeId}/sky.webp`)
  for (const path of requests) expect(existsSync('public' + path), path).toBe(true)
})

function deckDrawing() {
  const drawImage = vi.fn()
  const context = new Proxy({ drawImage }, {
    get(target, key) { return key === 'drawImage' ? target.drawImage : () => {} },
  }) as unknown as CanvasRenderingContext2D
  const sprite = { width: 740, height: 211 } as HTMLImageElement
  return { context, drawImage, sprite }
}

it('draws a skiff at the very same moving edge used to carry the rider', () => {
  const deck: Skiff = { id: 'packet', kind: 'skiff', x: 300, endX: 650, y: 240, w: 110, h: 14, tripTicks: 150, offset: 0 }
  const { context, sprite, drawImage } = deckDrawing()
  for (const tick of [0, 73, 150, 217]) {
    drawDistrictDeck(context, sprite, deck, tick)
    expect(drawImage).toHaveBeenLastCalledWith(sprite, deckAt(deck, tick).x, expect.any(Number), deck.w, expect.any(Number))
  }
})

it('keeps the clock walking surface through its warning and withdraws it after the countdown', () => {
  const deck: ClockLedge = { id: 'minute', kind: 'clock', x: 50, y: 140, w: 125, h: 14, openTicks: 120, warningTicks: 48, closedTicks: 60, offset: 0 }
  const { context, sprite, drawImage } = deckDrawing()
  for (const tick of [0, 120, 167]) drawDistrictDeck(context, sprite, deck, tick)
  expect(drawImage).toHaveBeenCalledTimes(3)
  drawDistrictDeck(context, sprite, deck, 168)
  expect(drawImage).toHaveBeenCalledTimes(3)
  drawDistrictDeck(context, sprite, deck, 228)
  expect(drawImage).toHaveBeenCalledTimes(4)
})

it('cycles two grounded idle poses, retaining a steady pose for reduced motion', () => {
  const idle = { grounded: true, vx: 0, vy: 0 }
  const frames = (reduced: boolean) => new Set(Array.from({ length: 120 }, (_, tick) =>
    courierFrame(idle, tick, reduced)))
  expect(frames(false)).toEqual(new Set([0, 4]))
  expect(frames(true)).toEqual(new Set([0]))
})

it('chooses separate ascent, apex and descent poses based on vertical velocity', () => {
  const air = (vy: number) => courierFrame({ grounded: false, vx: 150, vy }, 0, false)
  expect([air(-350), air(0), air(280)]).toEqual([3, 5, 6])
  expect(air(-18)).toBe(air(18))
})

it('keeps the original run frames and cadence', () => {
  const running = { grounded: true, vx: -120, vy: 0 }
  expect([0, 8, 16].map(tick => courierFrame(running, tick, false))).toEqual([1, 2, 1])
})
