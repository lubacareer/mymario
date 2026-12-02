import type { ClockLedge, Deck, Skiff } from './decks'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Platform extends Rect {
  kind: 'island' | 'ledge'
  oneWay?: true
}

export const ROUTE_ORDER = ['morning', 'carnival', 'viaduct', 'clocktower'] as const
export type RouteId = typeof ROUTE_ORDER[number]
interface Point { x: number; y: number }
export interface Level {
  id: RouteId
  name: string
  width: number
  height: number
  spawn: Point
  checkpoint: Point
  bell: Point
  platforms: Platform[]
  decks?: readonly Deck[]
  stamps: (Point & { id: string })[]
  patrols: { id: string; left: number; right: number; floorY: number; speed: number }[]
}

const island = (x: number, y: number, w: number, h: number): Platform =>
  ({ kind: 'island', x, y, w, h })
const ledge = (x: number, y: number, w: number): Platform =>
  ({ kind: 'ledge', x, y, w, h: 14 })

const platforms = [
  island(0, 264, 580, 80),
  island(648, 254, 350, 84),
  island(1090, 264, 370, 74),
  island(1526, 250, 544, 94),
  island(2140, 240, 320, 88),
  island(2530, 262, 366, 82),
  island(2990, 248, 226, 76),
  island(3292, 256, 348, 90),
  ledge(300, 204, 108),
  ledge(1910, 190, 90),
  ledge(2052, 128, 92),
]

const stamp = (id: string, x: number, y: number) => ({ id, x, y })

// Platform rectangles double as the visible landing surfaces. Prop coordinates
// are bottom centres, while collectible coordinates are circle centres.
export const LEVEL: Level = {
  id: 'morning',
  name: 'Morning Delivery',
  width: 3640,
  height: 360,
  spawn: { x: 56, y: 264 },
  checkpoint: { x: 1600, y: 250 },
  bell: { x: 3552, y: 256 },
  platforms,
  stamps: [
    stamp('yard', 188, 240),
    stamp('first-ascent', 556, 204), stamp('first-gap', 624, 168), stamp('first-descent', 692, 211),
    stamp('blue-ascent', 982, 194), stamp('blue-gap', 1048, 158), stamp('blue-descent', 1128, 201),
    stamp('windmill-roof', 1960, 162), stamp('windmill-spire', 2096, 102),
    stamp('final-ascent', 2882, 202), stamp('final-crossing', 2952, 166), stamp('final-descent', 3032, 209),
  ],
  patrols: [
    { id: 'mill', left: 1730, right: 1822, floorY: 250, speed: 34 },
    { id: 'meadow', left: 2638, right: 2748, floorY: 262, speed: 42 },
    { id: 'tower', left: 3390, right: 3482, floorY: 256, speed: 38 },
  ],
}

const carnival: Level = {
  id: 'carnival', name: 'Cloud Carnival', width: 3520, height: 360,
  spawn: { x: 56, y: 264 }, checkpoint: { x: 1782, y: 292 }, bell: { x: 3434, y: 248 },
  platforms: [
    island(0, 264, 734, 84), island(798, 258, 234, 82),
    // The long low promenade is a safe way back to either end of the moving float.
    island(1032, 292, 818, 64), island(1940, 264, 480, 86),
    island(2484, 258, 486, 80), island(3038, 248, 482, 88),
  ],
  stamps: [
    stamp('ticket', 132, 242), stamp('band-note', 256, 168), stamp('bass-clef', 478, 106),
    stamp('midway-gap', 768, 170), stamp('dock-ticket', 986, 237), stamp('kite-tail', 1190, 195),
    stamp('float-mail', 1390, 169), stamp('checkpoint-card', 1780, 266), stamp('starlight-gap', 1882, 200),
    stamp('star-post', 2135, 220), stamp('lantern-gap', 2452, 170), stamp('royal-post', 3340, 222),
  ],
  patrols: [
    { id: 'ticket-taker', left: 806, right: 840, floorY: 258, speed: 24 },
    { id: 'usher', left: 3038, right: 3072, floorY: 248, speed: 28 },
  ],
}

const skiff = (id: string, x: number, endX: number, y: number, w: number, tripTicks: number, offset: number): Skiff =>
  ({ kind: 'skiff', id, x, endX, y, w, h: 14, tripTicks, offset })

const clock = (id: string, x: number, y: number, w: number, offset: number): ClockLedge =>
  ({ kind: 'clock', id, x, y, w, h: 14, openTicks: 126, warningTicks: 48, closedTicks: 66, offset })

const viaduct: Level = {
  id: 'viaduct', name: 'Galeglass Viaduct', width: 2960, height: 360,
  spawn: { x: 64, y: 264 }, checkpoint: { x: 1490, y: 252 }, bell: { x: 2850, y: 242 },
  platforms: [
    island(0, 264, 400, 88), island(510, 252, 218, 80),
    island(1265, 252, 485, 84), island(2260, 252, 230, 80), island(2600, 242, 360, 86),
    { ...ledge(1020, 180, 202), oneWay: true }, { ...ledge(2022, 182, 195), oneWay: true },
  ],
  decks: [
    skiff('west-packet', 790, 1104, 236, 112, 155, 110),
    skiff('east-packet', 1830, 2100, 238, 108, 146, 52),
  ],
  stamps: [
    stamp('departure', 190, 239), stamp('wind-arch', 452, 183), stamp('west-dock', 628, 230),
    stamp('west-post', 882, 215), stamp('glass-roof', 1120, 157), stamp('west-arrival', 1300, 230),
    stamp('midspan', 1480, 229), stamp('east-dock', 1680, 230), stamp('east-roof', 2120, 160),
    stamp('leeward', 2330, 230), stamp('last-span', 2542, 174), stamp('bell-mail', 2790, 220),
  ],
  patrols: [],
}

const clocktower: Level = {
  id: 'clocktower', name: 'Midnight Clocktower', width: 3240, height: 360,
  spawn: { x: 64, y: 268 }, checkpoint: { x: 1520, y: 252 }, bell: { x: 3130, y: 248 },
  platforms: [
    island(0, 268, 400, 80),
    // The low gallery catches a missed teaching ledge and lets players try again.
    island(400, 306, 480, 58), island(880, 252, 420, 88),
    island(1410, 252, 364, 80), island(2350, 248, 180, 80), island(2868, 248, 372, 86),
    // Open lattice balconies allow the lower timing route to pass beneath.
    { ...ledge(2376, 186, 148), oneWay: true }, { ...ledge(2650, 156, 170), oneWay: true },
  ],
  decks: [
    clock('minute-hand', 495, 244, 134, 16), clock('hour-hand', 730, 236, 126, 198),
    skiff('escapement-car', 1785, 1965, 240, 120, 121, 86),
    clock('escapement-step', 2133, 230, 147, 40), clock('bell-step', 2630, 228, 128, 19),
  ],
  stamps: [
    stamp('night-post', 220, 246), stamp('minute-face', 568, 219), stamp('hour-face', 845, 213),
    stamp('gallery', 1040, 229), stamp('chime-gap', 1355, 177), stamp('keeper', 1520, 229),
    stamp('lift-ticket', 1800, 163), stamp('escapement', 2200, 206),
    stamp('dial-roof', 2480, 163), stamp('belfry-roof', 2730, 134),
    stamp('belfry-dock', 2920, 226), stamp('midnight-mail', 3060, 224),
  ],
  patrols: [],
}

export const ROUTES: Record<RouteId, Level> = { morning: LEVEL, carnival, viaduct, clocktower }
