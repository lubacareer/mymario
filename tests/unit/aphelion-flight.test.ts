import { describe, expect, it } from 'vitest'
import { COURSES, topSurfaceAt, type Course, type Surface } from '../../src/aphelion/courses'
import { createRun, MAX_SPEED, MIN_SPEED, STEP, stepRun, type FlightInput, type RunState } from '../../src/aphelion/simulation'
import { createProgressStore } from '../../src/aphelion/progress'
import { routes, fastLines, type FlightTrace } from '../fixtures/aphelion-routes'

const idle: FlightInput = { steer: 0, throttle: 0, jump: false }
const road: Surface = { xMin: -6, xMax: 6, zMin: 0, zMax: 1000, height: 0, kind: 'road' }
const testCourse: Course = { id: 'dawn', name: 'Test', description: '', gravity: 18, length: 950, surfaces: [road] }
const advance = (run: RunState, ticks: number, input = idle) => {
  for (let i = 0; i < ticks; i++) stepRun(run, input)
}

describe('flight dynamics', () => {
  it('steers continuously, bounds the throttle and retains the selected speed on release', () => {
    const run = createRun(testCourse)
    advance(run, 30, { ...idle, steer: 1 })
    expect(run.x).toBeCloseTo(3)
    advance(run, 120, { ...idle, throttle: 1 })
    expect(run.speed).toBe(MAX_SPEED)
    advance(run, 30)
    expect(run.speed).toBe(MAX_SPEED)
    advance(run, 240, { ...idle, throttle: -1 })
    expect(run.speed).toBe(MIN_SPEED)
  })

  it('gives the same jump height at both speeds and a longer jump at higher speed', () => {
    const jump = (speed: number) => {
      const run = createRun(testCourse)
      run.speed = speed
      expect(stepRun(run, { ...idle, jump: true })).toContain('jump')
      expect(stepRun(run, { ...idle, jump: true })).not.toContain('jump')
      let apex = run.y
      while (!run.grounded && run.status === 'racing') {
        stepRun(run, idle)
        apex = Math.max(apex, run.y)
      }
      expect(run.grounded).toBe(true)
      expect(run.y).toBe(0)
      return { apex, distance: run.z }
    }
    const slow = jump(MIN_SPEED)
    const fast = jump(MAX_SPEED)
    expect(fast.apex).toBeCloseTo(slow.apex)
    expect(fast.distance).toBeCloseTo(slow.distance * MAX_SPEED / MIN_SPEED)
  })

  it('uses the same elevated deck for landing, shadow, and high front face impacts', () => {
    const ledge: Surface = { ...road, height: 1.25, zMin: 9, zMax: 90 }
    const course: Course = { ...testCourse, surfaces: [road, ledge] }
    expect(topSurfaceAt(course, 0, 14)).toBe(ledge)
    const hit = createRun(course)
    advance(hit, 100)
    expect(hit.failure).toBe('impact')
    const clear = createRun(course)
    stepRun(clear, { ...idle, jump: true })
    advance(clear, 90)
    expect(clear.status).toBe('racing')
    expect(clear.grounded).toBe(true)
    expect(clear.y).toBe(1.25)
  })

  it.each([
    { edge: 'front', x: 4, z: 82.733333, steer: 0 },
    { edge: 'left side', x: 2.92, z: 84, steer: 1 },
    { edge: 'right side at the front corner', x: 5.08, z: 82.94, steer: -1 },
  ] as const)('hits the Iceglass spur when the skid enters its $edge below the top', ({ x, z, steer }) => {
    const run = Object.assign(createRun(COURSES[1]), { x, z, y: 1.00125, vy: -9.225, grounded: false })
    expect(stepRun(run, { ...idle, steer })).toContain('crash')
    expect(run.failure).toBe('impact')
  })

  it('lands after clearing the front of the same spur earlier in the tick', () => {
    const run = Object.assign(createRun(COURSES[1]), { x: 4, z: 82.94, y: 1.00125, vy: -9.225, grounded: false })
    stepRun(run, idle)
    expect(run).toMatchObject({ status: 'racing', y: 0.9, grounded: true })
  })

  it('hits a raised face when ascending from below even if the tick ends above it', () => {
    const run = Object.assign(createRun(COURSES[1]), { x: 4, z: 82.95, y: 0.83, vy: 6.225, grounded: false })
    expect(stepRun(run, idle)).toContain('crash')
    expect(run.failure).toBe('impact')
  })

  it('ends a run from a fall or barrier contact and restarts with full meters', () => {
    const run = createRun({ ...testCourse, surfaces: [{ ...road, zMax: 5 }] })
    advance(run, 150)
    expect(run.failure).toBe('fall')
    const barrier: Surface = { ...road, zMin: 4, height: 4, kind: 'barrier' }
    const blocked = createRun({ ...testCourse, surfaces: [road, barrier] })
    advance(blocked, 40)
    expect(blocked.failure).toBe('impact')
    const after = { ...blocked }
    expect(stepRun(blocked, { ...idle, jump: true })).toEqual([])
    expect(blocked).toEqual(after)
    expect(createRun(blocked.course)).toMatchObject({ x: 0, z: 0, elapsed: 0, fuel: 100, oxygen: 100, status: 'racing' })
  })

  it('burns more fuel at speed while oxygen depends only on time, and ends on either depletion', () => {
    const slower = createRun(testCourse)
    const faster = createRun(testCourse)
    faster.speed = MAX_SPEED
    advance(slower, 60)
    advance(faster, 60)
    expect(faster.oxygen).toBeCloseTo(slower.oxygen)
    expect(faster.fuel).toBeLessThan(slower.fuel)
    slower.oxygen = 0.01
    faster.fuel = 0.01
    expect(stepRun(slower, idle)).toContain('crash')
    expect(stepRun(faster, idle)).toContain('crash')
    expect(slower).toMatchObject({ failure: 'oxygen', oxygen: 0 })
    expect(faster).toMatchObject({ failure: 'fuel', fuel: 0 })
  })

  it('refills once on contact and skips a strip cleared in the air', () => {
    const supply: Surface = { ...road, zMin: 3, zMax: 12, kind: 'supply' }
    const course: Course = { ...testCourse, surfaces: [road, supply] }
    const run = createRun(course)
    const events = []
    for (let n = 0; n < 45; n++) events.push(...stepRun(run, idle))
    expect(events).toEqual(['refill'])
    expect(run.fuel).toBeLessThan(100)
    const airborne = createRun(course)
    stepRun(airborne, { ...idle, jump: true })
    for (let n = 0; n < 45; n++) expect(stepRun(airborne, idle)).not.toContain('refill')
  })

  it('awards a finish only for crossing the painted stripe inside its edges', () => {
    const launchAtEdge = (x: number) => Object.assign(createRun(testCourse), {
      x, y: 1, z: testCourse.length - 0.01, grounded: false,
    })
    const missed = launchAtEdge(6.05)
    advance(missed, 3, { ...idle, steer: -1 })
    expect(missed.x).toBeLessThan(6)
    expect(missed.status).not.toBe('finished')
    const clear = launchAtEdge(5.95)
    expect(stepRun(clear, { ...idle, steer: 1 })).toContain('finish')
  })

  it.each([
    { approach: 'airborne below', y: 0.015, vy: -3, grounded: false, expected: false },
    { approach: 'airborne above', y: 0.15, vy: -3, grounded: false, expected: true },
    { approach: 'on the deck', y: 0, vy: 0, grounded: true, expected: true },
  ])('checks the $approach crossing before steering off the Ember finish deck', ({ y, vy, grounded, expected }) => {
    const run = Object.assign(createRun(COURSES[2]), { x: -0.775, z: 499.84, y, vy, grounded })
    const events = stepRun(run, { ...idle, steer: 1 })
    expect(events.includes('finish')).toBe(expected)
  })

  it('finishes when a descent lands on the finish deck before crossing the stripe', () => {
    const run = Object.assign(createRun(COURSES[2]), { x: -2, z: 499.75, y: 0.01, vy: -3, grounded: false })
    expect(stepRun(run, idle)).toContain('finish')
    expect(run.grounded).toBe(true)
  })
})

function flyTrace(course: Course, trace: FlightTrace) {
  const run = createRun(course)
  const events = []
  const elevatedLandings: number[] = []
  for (let tick = 0; run.status === 'racing'; tick++) {
    const steer = trace.steering.find(([start, end]) => tick >= start && tick < end)?.[2] ?? 0
    const throttle = trace.accelerate?.some(([start, end]) => tick >= start && tick < end) ? 1 : 0
    const airborne = !run.grounded
    events.push(...stepRun(run, { steer, throttle, jump: trace.jumps.includes(tick) }))
    if (airborne && run.grounded && run.y > 0) elevatedLandings.push(run.y)
  }
  return { run, events, elevatedLandings }
}

describe('authored courses', () => {
  it('extends the cup beyond Ember and keeps the original roads in order', () => {
    expect(COURSES.map(c => c.id)).toEqual(['dawn', 'iceglass', 'ember', 'aurora', 'perihelion'])
  })

  it('retunes the original three roads while retaining a generous first landing', () => {
    const [dawn, ice, ember] = COURSES
    expect(topSurfaceAt(dawn, 0, 77)).toBeUndefined()
    expect(topSurfaceAt(dawn, 0, 78)).toBeDefined()
    expect(topSurfaceAt(dawn, 0, 399)).toBeUndefined()
    expect(topSurfaceAt(ice, -3, 303)).toBeUndefined()
    expect(topSurfaceAt(ice, -3, 304)).toMatchObject({ xMin: -6.5, xMax: 1 })
    expect(topSurfaceAt(ember, -3, 303)).toBeUndefined()
    expect(topSurfaceAt(ember, -3, 304)).toMatchObject({ xMin: -5.8, xMax: 0.4 })
    expect(topSurfaceAt(ember, -3, 361)?.kind).toBe('barrier')
  })
  for (const course of COURSES) {
    it(`clears ${course.name} using only player inputs and the supply line`, () => {
      const route = routes[course.id]
      const { run, events } = flyTrace(course, route)
      expect({ status: run.status, z: Math.round(run.z), failure: run.failure }).toMatchObject({ status: 'finished' })
      expect(events).toContain('refill')
      expect(events.at(-1)).toBe('finish')
      expect(run.fuel).toBeGreaterThan(0)
      expect(run.oxygen).toBeGreaterThan(0)
      expect(Math.abs(run.elapsed / STEP - route.finishTick)).toBeLessThanOrEqual(2)
    })
  }

  for (const id of ['aurora', 'perihelion'] as const) {
    const course = COURSES.find(c => c.id === id)!
    const main = routes[id]
    it(`allows every mandatory ${id} jump six ticks early or late`, () => {
      for (let i = 0; i < main.jumps.length; i++) {
        for (let offset = -6; offset <= 6; offset++) {
          const jumps = main.jumps.map((tick, j) => j === i ? tick + offset : tick)
          const { run } = flyTrace(course, { ...main, jumps })
          expect(run.status, `jump ${i + 1}, offset ${offset}`).toBe('finished')
          expect(Math.min(run.fuel, run.oxygen)).toBeGreaterThan(20)
        }
      }
    })
    it(`offers an earlier ${id} clear over its raised direct rail`, () => {
      const quick = flyTrace(course, fastLines[id])
      const safe = flyTrace(course, main)
      expect(quick.run.status).toBe('finished')
      expect(quick.elevatedLandings).toHaveLength(1)
      expect(safe.elevatedLandings).toHaveLength(0)
      expect(quick.events.filter(event => event === 'refill')).toHaveLength(id === 'aurora' ? 0 : 1)
      expect(quick.run.elapsed).toBeLessThan(safe.run.elapsed)
      expect(Math.min(quick.run.fuel, quick.run.oxygen)).toBeGreaterThan(15)
    })
  }

  it('makes the Perihelion refill necessary even for a perfect cruise', () => {
    const course = COURSES.find(c => c.id === 'perihelion')!
    // A continuous flat deck is the most forgiving possible route without a refill.
    const run = createRun({ ...course, surfaces: [{ ...road, zMax: course.length + 1 }] })
    while (run.status === 'racing') stepRun(run, { ...idle, throttle: 1 })
    expect(run.status).toBe('crashed')
    expect(['fuel', 'oxygen']).toContain(run.failure)
    expect(run.z).toBeLessThan(course.length)
  })

  it('allows a slightly short throttle hold on the Perihelion service line', () => {
    const main = routes.perihelion
    const accelerate = main.accelerate!.map(([start, end]): [number, number] => [start, end - 2])
    expect(flyTrace(COURSES[4], { ...main, accelerate }).run.status).toBe('finished')
  })

  it('offers a full-throttle clear via the raised Iceglass spurs', () => {
    const run = createRun(COURSES[1])
    const jumps = [62, 267, 371]
    let next = 0
    let spurLandings = 0
    while (run.status === 'racing') {
      const jump = run.z >= jumps[next]
      if (jump) next++
      const wasAirborne = !run.grounded
      stepRun(run, { steer: run.x < 4 ? 1 : 0, throttle: 1, jump })
      if (wasAirborne && run.grounded && run.y > 0) spurLandings++
    }
    expect(run.status).toBe('finished')
    expect(spurLandings).toBe(2)
    expect(run.oxygen).toBeGreaterThan(0)
  })

  it('offers a full-speed Ember bypass that avoids the service lane speed limit', () => {
    const course = COURSES[2]
    const fast = createRun(course)
    const jumps = [70, 194, 282, 378]
    const events = []
    let next = 0
    while (fast.status === 'racing') {
      const jump = fast.z >= jumps[next]
      if (jump) next++
      const target = fast.z < 245 ? 4 : -4
      const steer = Math.abs(fast.x - target) < 0.1 ? 0 : fast.x < target ? 1 : -1
      events.push(...stepRun(fast, { steer, throttle: 1, jump }))
    }
    expect(fast.status).toBe('finished')
    expect(events).not.toContain('refill')
    expect(fast.speed).toBe(MAX_SPEED)
    const service = createRun(course)
    Object.assign(service, { z: 209.9, x: -4, speed: MAX_SPEED, oxygen: 10 })
    expect(stepRun(service, idle)).toContain('refill')
    expect(service.oxygen).toBe(100)
    expect(service.speed).toBeLessThan(fast.speed)
    const dockSpeed = service.speed
    advance(service, 10, { ...idle, throttle: 1 })
    expect(service.speed).toBe(dockSpeed)
  })
})

const legacyKey = 'aphelion-run.best-times.v1'

function memoryStorage() {
  const entries = new Map<string, string>()
  return {
    get length() { return entries.size },
    key: (index: number) => [...entries.keys()][index] ?? null,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value) },
    removeItem: (key: string) => { entries.delete(key) },
  }
}

describe('cup progress', () => {
  it('carries saved Ember champions into Aurora and unlocks the finale only after an Aurora clear', () => {
    const storage = memoryStorage()
    storage.setItem(legacyKey, JSON.stringify({ dawn: 24.1, iceglass: 24.4, ember: 25.3 }))
    const store = createProgressStore(storage)
    expect(store.isUnlocked('aurora')).toBe(true)
    expect(store.isUnlocked('perihelion')).toBe(false)
    store.recordClear('aurora', 29)
    const restored = createProgressStore(storage)
    expect(restored.isUnlocked('perihelion')).toBe(true)
    expect(restored.bestTimes).toEqual({ dawn: 24.1, iceglass: 24.4, ember: 25.3, aurora: 29 })
  })
  it('imports preview records before a legacy tab rewrites its three-course save', () => {
    const storage = memoryStorage()
    const preview = { dawn: 24, iceglass: 25, ember: 26, aurora: 29, perihelion: 30 }
    storage.setItem(legacyKey, JSON.stringify(preview))
    const current = createProgressStore(storage)
    expect(current.bestTimes).toEqual(preview)
    expect(storage.getItem(legacyKey)).toBe(JSON.stringify(preview))
    storage.setItem(legacyKey, JSON.stringify({ dawn: 23, iceglass: 28, ember: 26 }))
    const restored = createProgressStore(storage)
    expect(restored.bestTimes).toEqual({ ...preview, dawn: 23 })
    expect(restored.isUnlocked('perihelion')).toBe(true)
    restored.recordClear('perihelion', 27)
    expect(JSON.parse(storage.getItem(legacyKey)!)).toEqual({ dawn: 23, iceglass: 28, ember: 26 })
  })

  it.each(['dawn', 'iceglass'] as const)('preserves an overlapping %s clear from another tab', course => {
    const storage = memoryStorage()
    const first = createProgressStore(storage)
    first.recordClear('dawn', 25)
    const second = createProgressStore(storage)
    const write = storage.setItem
    storage.setItem = (key, value) => {
      // The second tab saves after the first read its snapshot, before the pending write.
      storage.setItem = write
      second.recordClear(course, 18)
      write(key, value)
    }
    first.recordClear('dawn', 19)
    const expected = course === 'dawn' ? { dawn: 18 } : { dawn: 19, iceglass: 18 }
    expect(createProgressStore(storage).bestTimes).toEqual(expected)
  })

  it('retains a persisted record if an improvement fails, and retries session records on the next clear', () => {
    const storage = memoryStorage()
    const store = createProgressStore(storage)
    store.recordClear('dawn', 26)
    const write = storage.setItem
    storage.setItem = () => { throw new Error('Temporarily full') }
    store.recordClear('dawn', 23)
    expect(store.bestTimes.dawn).toBe(23)
    expect(createProgressStore(storage).bestTimes.dawn).toBe(26)
    storage.setItem = write
    store.recordClear('iceglass', 25)
    expect(createProgressStore(storage).bestTimes).toEqual({ dawn: 23, iceglass: 25 })
    expect(storage.length).toBe(2)
  })

  it('restores a valid v2 record despite a damaged legacy save and ignores gaps in the cup', () => {
    const storage = memoryStorage()
    storage.setItem(legacyKey, 'incomplete JSON')
    const prefix = 'aphelion-run.best-times.v2:'
    storage.setItem(prefix + 'dawn:22.5', 'cleared')
    storage.setItem(prefix + 'dawn:-1', 'cleared')
    storage.setItem(prefix + 'dawn:1:extra', 'cleared')
    storage.setItem(prefix + 'iceglass:21', 'damaged')
    storage.setItem(prefix + 'ember:26', 'cleared')
    const store = createProgressStore(storage)
    expect(store.bestTimes).toEqual({ dawn: 22.5 })
    expect(store.isUnlocked('iceglass')).toBe(true)
    expect(store.isUnlocked('aurora')).toBe(false)
  })

  it('unlocks roads in order, retains best times, and restores them on reload', () => {
    const storage = memoryStorage()
    const store = createProgressStore(storage)
    expect(store.isUnlocked('dawn')).toBe(true)
    expect(store.isUnlocked('iceglass')).toBe(false)
    store.recordClear('iceglass', 20)
    expect(store.bestTimes.iceglass).toBeUndefined()
    store.recordClear('dawn', 25)
    store.recordClear('dawn', 28)
    store.recordClear('dawn', 24)
    const next = createProgressStore(storage)
    expect(next.bestTimes.dawn).toBe(24)
    expect(next.isUnlocked('iceglass')).toBe(true)
    next.recordClear('iceglass', 23)
    expect(next.isUnlocked('ember')).toBe(true)
  })

  it('keeps the entire cup playable in memory with denied reads and writes', () => {
    const denied = () => { throw new Error('Storage denied') }
    const store = createProgressStore({ ...memoryStorage(), getItem: denied, key: denied, setItem: denied })
    for (const course of COURSES) {
      expect(store.isUnlocked(course.id)).toBe(true)
      store.recordClear(course.id, 27)
      expect(store.bestTimes[course.id]).toBe(27)
    }
  })

  it.each(['invalid json', 'null', '[]', '{"dawn":-2,"iceglass":1}', '{"dawn":"bad"}', '{"iceglass":2}'])(
    'handles malformed or nonsequential progress %s', raw => {
      const storage = memoryStorage()
      storage.setItem(legacyKey, raw)
      const store = createProgressStore(storage)
      expect(store.bestTimes).toEqual({})
      expect(store.isUnlocked('ember')).toBe(false)
    },
  )
})
