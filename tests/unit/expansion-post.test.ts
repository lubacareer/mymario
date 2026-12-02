import { expect, it } from 'vitest'
import { ROUTES, type RouteId } from '../../src/game/level'
import { floatAt } from '../../src/game/carnival'
import { createGame, stepGame, type GameState } from '../../src/game/simulation'
import { deckAt } from '../../src/game/decks'
import { expansionRoutes, lowerRoutes, type DeliveryInput } from '../fixtures/bellwind-expansion'
import { carnivalFinishTick, carnivalInputTrace } from '../fixtures/carnival-route'

const deliveries = { ...expansionRoutes, carnival: { trace: carnivalInputTrace, finishTick: carnivalFinishTick } }
const idle = { direction: 0, jumpPressed: false, jumpHeld: false } as const
function* play(state: GameState, trace: readonly DeliveryInput[], duration: number) {
  let held = false, index = 0
  let direction: DeliveryInput['direction'] = 0
  for (let tick = 0; tick < duration && state.status === 'playing'; tick++) {
    const change = trace[index]?.tick === tick ? trace[index++] : undefined
    const jump: boolean = change?.jump ?? held
    direction = change?.direction ?? direction
    yield stepGame(state, { direction, jumpPressed: jump && !held, jumpHeld: jump })
    held = jump
  }
}

it.each(['morning', 'viaduct', 'clocktower'] as const)('lets both couriers collect every stamp on %s', id => {
  const { trace, finishTick } = expansionRoutes[id]
  for (const hero of ['nia', 'finn'] as const) {
    const state = createGame(hero, id)
    expect([...play(state, trace, finishTick)].at(-1)).toContain('victory')
    expect(state.status).toBe('won')
    expect(state.collected.size).toBe(12)
    expect(state.checkpoint).toBe(true)
    expect(state.lives).toBe(3)
  }
})

it.each(['viaduct', 'clocktower'] as const)('allows seven consecutive takeoff ticks on both paths through %s', id => {
  for (const route of [expansionRoutes[id], lowerRoutes[id]]) {
    const upper = route === expansionRoutes[id]
    for (const takeoff of route.trace.filter(c => c.jump)) {
      for (let offset = -3; offset <= 3; offset++) {
        const trace = route.trace.map(c => c === takeoff ? { ...c, tick: c.tick + offset } : c)
        const state = createGame('nia', id)
        let landedOnRoof = false
        for (const events of play(state, trace, route.finishTick + 20)) {
          if (state.player.grounded && state.player.y + state.player.h < 200) landedOnRoof = true
          if (events.includes('hurt')) break
        }
        const attempt = `${id} at tick ${takeoff.tick + offset}`
        expect(state.status, attempt).toBe('won')
        expect(state.lives, attempt).toBe(3)
        expect(landedOnRoof, attempt).toBe(upper)
        expect(state.collected.size, attempt).toBe(upper ? 12 : 10)
      }
    }
  }
  expect(expansionRoutes[id].finishTick).toBeLessThan(lowerRoutes[id].finishTick)
})

it.each(['viaduct', 'clocktower'] as const)('keeps the actual main-line takeoffs and landings on %s within reach', id => {
  const state = createGame('finn', id)
  const route = lowerRoutes[id]
  const ground = state.level.platforms.map(p => ({ ...p, id: `ground-${p.x}` }))
  let previous: { id: string; x: number; y: number; w: number } | undefined
  let crossings = 0
  for (const events of play(state, route.trace, route.finishTick)) {
    expect(events).not.toContain('hurt')
    if (!state.player.grounded) continue
    const decks = (state.level.decks ?? []).map(deck => ({ id: deck.id, ...deckAt(deck, state.ticks) }))
    const supports = [...ground, ...decks.filter(deck => deck.phase !== 'retracted')]
    const player = state.player
    const current = supports.find(p => p.y === player.y + player.h && player.x < p.x + p.w && player.x + player.w > p.x)!
    if (previous && previous.id !== current.id) {
      const rise = previous.y - current.y
      const gap = current.x - (previous.x + previous.w)
      expect(rise).toBeLessThanOrEqual(32)
      expect(gap, `${previous.id} to ${current.id}`).toBeLessThanOrEqual(rise > 0 ? 115 : 135)
      crossings++
    }
    previous = current
  }
  expect(crossings).toBe(id === 'viaduct' ? 6 : 9)
  expect(state.status).toBe('won')
})

it.each(Object.keys(deliveries) as RouteId[])('finishes %s after a checkpoint fall and on a fresh retry', id => {
  const { trace, finishTick } = deliveries[id]
  const state = createGame('finn', id)
  for (const events of play(state, trace, finishTick)) {
    if (events.includes('checkpoint')) break
  }
  expect(state.checkpoint).toBe(true)
  const arrival = state.ticks - 1
  const earned = [...state.collected]
  for (let i = 0; i < 240 && state.lives === 3; i++) stepGame(state, { ...idle, direction: 1 })
  expect(state.lives).toBe(2)
  expect(state.player.x + state.player.w / 2).toBe(state.level.checkpoint.x)
  expect(earned.every(stamp => state.collected.has(stamp))).toBe(true)

  // Let the mill patrol clear or the escapement car return to the dock.
  const wait = { morning: 35, carnival: 0, viaduct: 0, clocktower: 115 }[id]
  for (let tick = 0; tick < wait; tick++) stepGame(state, idle)
  const remaining = [{ tick: 0, direction: 1, jump: false } as const,
    ...trace.filter(c => c.tick > arrival).map(c => ({ ...c, tick: c.tick - arrival }))]
  expect([...play(state, remaining, finishTick)].at(-1)).toContain('victory')
  expect(state.lives).toBe(2)
  expect(state.collected.size).toBe(12)

  const retry = createGame('finn', id)
  expect(retry.checkpoint).toBe(false)
  expect(retry.collected.size).toBe(0)
  expect([...play(retry, trace, finishTick)].at(-1)).toContain('victory')
  expect(retry.lives).toBe(3)
})

it('warns for at least 0.6 seconds before a clock ledge drops its rider into the teaching gallery', () => {
  const state = createGame('nia', 'clocktower')
  const clocks = state.level.decks?.filter(deck => deck.kind === 'clock') ?? []
  expect(clocks.length).toBeGreaterThan(0)
  for (const clock of clocks) expect(clock.warningTicks).toBeGreaterThanOrEqual(36)
  const clock = clocks[0]
  state.ticks = clock.openTicks - clock.offset - 1
  Object.assign(state.player, { x: clock.x + 40, y: clock.y - state.player.h })
  for (let i = 0; i < clock.warningTicks; i++) {
    const events = stepGame(state, idle)
    expect(events.includes('clock-warning')).toBe(i === 0)
    expect(deckAt(clock, state.ticks)).toMatchObject({ phase: 'warning', ticksRemaining: clock.warningTicks - i })
    expect(state.player.grounded).toBe(true)
  }
  stepGame(state, idle)
  expect(deckAt(clock, state.ticks).phase).toBe('retracted')
  expect(state.player.grounded).toBe(false)
  for (let i = 0; i < 30; i++) stepGame(state, idle)
  expect(state.player.y + state.player.h).toBe(306)
  expect(state.player.grounded).toBe(true)
  expect(state.lives).toBe(3)
})

it('adds the two expert deliveries after Carnival and keeps twelve stamps on each', () => {
  expect(Object.keys(ROUTES)).toEqual(['morning', 'carnival', 'viaduct', 'clocktower'])
  for (const level of Object.values(ROUTES)) {
    expect(new Set(level.stamps.map(stamp => stamp.id)).size).toBe(12)
  }
})

it('keeps the tutorial gap and raises the difficulty at two later marked crossings', () => {
  const islands = ROUTES.morning.platforms.filter(p => p.kind === 'island')
  const gap = (index: number) => islands[index + 1].x - islands[index].x - islands[index].w
  expect(gap(0)).toBe(68)
  expect([gap(1), gap(5)]).toEqual([92, 94])
})

it('marks both tiers of the optional windmill roof with mail', () => {
  const roofs = ROUTES.morning.platforms.filter(p => p.kind === 'ledge' && p.x > 1800)
  expect(roofs).toHaveLength(2)
  for (const roof of roofs) {
    expect(ROUTES.morning.stamps.some(s => s.x >= roof.x && s.x < roof.x + roof.w &&
      s.y >= roof.y - 40 && s.y < roof.y)).toBe(true)
  }
})

it('narrows the Carnival float and widens the first crossing beyond the checkpoint', () => {
  expect(floatAt(0).w).toBe(128)
  const [, , midway, grandstand] = ROUTES.carnival.platforms
  expect(grandstand.x - midway.x - midway.w).toBe(90)
})
