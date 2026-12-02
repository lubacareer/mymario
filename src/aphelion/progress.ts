import { COURSES, type CourseId } from './courses'

type Times = Partial<Record<CourseId, number>>
type RecordsByCourse = Partial<Record<CourseId, number[]>>
type SaveStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem' | 'removeItem'>
const LEGACY_KEY = 'aphelion-run.best-times.v1'
const RECORD_PREFIX = 'aphelion-run.best-times.v2:'

function availableStorage(): SaveStorage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function validTime(time: unknown): time is number {
  return typeof time === 'number' && Number.isFinite(time) && time > 0
}

function recordKey(id: CourseId, time: number) {
  return RECORD_PREFIX + id + ':' + time
}

function readLegacyTimes(storage: SaveStorage | null): Times {
  const times: Times = {}
  try {
    const raw = storage?.getItem(LEGACY_KEY)
    if (!raw) return times
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return times
    // Only a chain of valid clears can unlock the next road.
    for (const { id } of COURSES) {
      const time: unknown = (parsed as Record<string, unknown>)[id]
      if (!validTime(time)) break
      times[id] = time
    }
  } catch {
    // A malformed or inaccessible legacy save can coexist with valid v2 records.
  }
  return times
}

function readRecords(storage: SaveStorage | null): RecordsByCourse {
  const records: RecordsByCourse = {}
  if (!storage) return records
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (!key?.startsWith(RECORD_PREFIX)) continue
      const [name, timeText] = key.slice(RECORD_PREFIX.length).split(':')
      const id = COURSES.find(course => course.id === name)?.id
      const time = Number(timeText)
      if (!id || !validTime(time) || key !== recordKey(id, time) || storage.getItem(key) !== 'cleared') continue
      const times = records[id] ??= []
      times.push(time)
    }
  } catch {
    // Keep session records available when storage access is denied.
  }
  return records
}

export function createProgressStore(storage: SaveStorage | null = availableStorage()) {
  const bestTimes: Times = {}
  function refresh() {
    const legacy = readLegacyTimes(storage)
    const records = readRecords(storage)
    for (const { id } of COURSES) {
      let best = Math.min(legacy[id] ?? Infinity, bestTimes[id] ?? Infinity)
      for (const time of records[id] ?? []) best = Math.min(best, time)
      if (!Number.isFinite(best)) break // Only consecutive clears count toward the cup.
      bestTimes[id] = best
    }
    return records
  }

  function persist(records: RecordsByCourse) {
    if (!storage) return
    try {
      for (const { id } of COURSES) {
        const best = bestTimes[id]
        if (best === undefined) break
        const saved = records[id] ?? []
        // Each time has its own key. Another tab can only remove it after saving a faster time.
        if (!saved.includes(best)) storage.setItem(recordKey(id, best), 'cleared')
        for (const time of saved) {
          if (time > best) storage.removeItem(recordKey(id, time))
        }
      }
    } catch {
      // Keep session bests and retry outstanding writes on the next clear.
    }
  }

  persist(refresh())

  function isUnlocked(id: CourseId) {
    const index = COURSES.findIndex(course => course.id === id)
    return index === 0 || (index > 0 && bestTimes[COURSES[index - 1].id] !== undefined)
  }
  function recordClear(id: CourseId, seconds: number) {
    if (!validTime(seconds)) return
    const records = refresh()
    if (!isUnlocked(id)) return
    bestTimes[id] = Math.min(bestTimes[id] ?? Infinity, seconds)
    persist(records)
  }
  return { bestTimes, isUnlocked, recordClear }
}
