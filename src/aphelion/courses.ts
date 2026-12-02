export type CourseId = 'dawn' | 'iceglass' | 'ember' | 'aurora' | 'perihelion'

/** World coordinates are metres. Z increases down the road and Y increases upwards. */
export interface Surface {
  xMin: number
  xMax: number
  zMin: number
  zMax: number
  height: number
  kind: 'road' | 'supply' | 'barrier'
  speedLimit?: number
}

export interface Course {
  id: CourseId
  name: string
  description: string
  length: number
  gravity: number
  surfaces: Surface[]
  markings?: RoadMark[]
}

export interface RoadMark {
  x: number
  z: number
  kind: 'left' | 'right' | 'takeoff' | 'accelerate'
}

const mark = (z: number, x: number, kind: RoadMark['kind']): RoadMark => ({ x, z, kind })
const road = (zMin: number, zMax: number, xMin = -6, xMax = 6, height = 0): Surface =>
  ({ zMin, zMax, xMin, xMax, height, kind: 'road' })
const supply = (zMin: number, zMax: number, xMin = -6, xMax = 6): Surface =>
  ({ ...road(zMin, zMax, xMin, xMax), kind: 'supply' })
const barrier = (zMin: number, zMax: number, xMin: number, xMax: number): Surface =>
  ({ ...road(zMin, zMax, xMin, xMax, 4.5), kind: 'barrier' })

export const COURSES: Course[] = [
  {
    id: 'dawn', name: 'Dawn Array', length: 480, gravity: 18,
    description: 'Wide decks, three sunlit gaps, and a full-width supply strip.',
    surfaces: [
      road(0, 64), road(78, 152), barrier(117, 125, -1.9, 1.9),
      supply(152, 164), road(164, 240), road(255, 328, -1.5, 7),
      road(328, 385), road(400, 492),
    ],
  },
  {
    id: 'iceglass', name: 'Iceglass Relay', length: 480, gravity: 13.5,
    description: 'Float farther in low gravity. Wide left landings offer a safer line.',
    surfaces: [
      road(0, 73),
      // A raised right-hand spur offers an earlier but narrower landing.
      road(90, 167, -7, 1.7), road(83, 153, 3, 5, 0.9), road(153, 167, 3, 5),
      road(167, 213), supply(213, 227, -6, -0.6), road(213, 227, -0.6, 6),
      road(227, 280), road(304, 330, -6.5, 1), road(293, 330, 3, 5, 0.9),
      road(330, 385), barrier(340, 352, -1.4, 1.4), road(401, 492, -1, 7),
    ],
  },
  {
    id: 'ember', name: 'Ember Foundry', length: 500, gravity: 22.5,
    description: 'Heavy gravity. Refuel at 20 m/s on the left or jump right at full speed.',
    surfaces: [
      road(0, 79), road(91, 145, -1.3, 6.4), barrier(120, 128, -1.9, 1.9),
      road(145, 198),
      // The service viaduct stays level through the fork. The direct line must clear a gap.
      road(198, 210, -6, -1), { ...supply(210, 223, -6, -1), speedLimit: 20 }, road(223, 244, -6, -1),
      road(198, 200, 0.3, 6), road(216, 244, 0.3, 6), road(244, 290),
      road(304, 336, -5.8, 0.4), road(336, 386), barrier(356, 368, -3.1, 0.7),
      road(399, 512, -6, -0.7),
    ],
  },
  {
    id: 'aurora', name: 'Aurora Switchyard', length: 575, gravity: 18,
    description: 'Follow the arrows between receiving decks. Refuel on the wide left line or take the narrow right rail at speed.',
    surfaces: [
      road(0, 75), road(90, 145, 0.5, 5.5), road(145, 220), barrier(180, 196, 0, 6),
      road(236, 262, -5.5, -0.5), supply(262, 278, -5.5, -0.5), road(278, 280, -5.5, -0.5),
      // This unserviced rail rewards staying fast and steering back right after the signal block.
      road(242, 280, 2.4, 4.8, 0.55),
      road(280, 336), barrier(307, 318, -6, 0), road(353, 393, 0.5, 5.5),
      road(393, 466), barrier(437, 447, 0, 6), road(483, 587, -5.5, -0.5),
    ],
    markings: [
      mark(24, 0, 'right'), mark(71, 3, 'takeoff'), mark(150, 2.5, 'left'), mark(216, -3, 'takeoff'),
      mark(215, 3.5, 'takeoff'), mark(284, -3, 'right'), mark(333, 3, 'takeoff'),
      mark(398, 3, 'left'), mark(463, -3, 'takeoff'),
    ],
  },
  {
    id: 'perihelion', name: 'Perihelion Gauntlet', length: 740, gravity: 20,
    description: 'Build to 28 m/s. Refuel on the left at 20 m/s, then follow the runway or jump early onto the raised hot rail.',
    surfaces: [
      road(0, 90), road(112, 148, 0.5, 5.5), road(148, 200), barrier(181, 190, 0, 6),
      road(216, 254, -5.5, -0.5), { ...supply(254, 297, -5.5, -0.5), speedLimit: 20 },
      // Leap off the service strip after refilling to resume acceleration before the main runway.
      road(275, 302, 1.5, 4.5, 0.6), road(297, 360), barrier(338, 345, -6, 0),
      road(383, 440, 0.5, 5.5), road(440, 525), barrier(478, 493, 0, 6),
      road(544, 602, -5, -0.5), road(602, 655), road(674, 752, 0.5, 5),
    ],
    markings: [
      mark(14, 0, 'accelerate'), mark(34, 0, 'right'), mark(86, 3, 'takeoff'), mark(150, 3, 'left'),
      mark(193, -3, 'takeoff'), mark(263, -3, 'right'), mark(301, -3, 'accelerate'),
      mark(307, -2, 'right'), mark(357, 3, 'takeoff'), mark(445, 3, 'left'), mark(521, -3, 'takeoff'),
      mark(605, -3, 'right'), mark(652, 3, 'takeoff'),
    ],
  },
]

/** The ship's central landing skid and the rendered shadow query these same deck edges. */
export function topSurfaceAt(course: Course, x: number, z: number): Surface | undefined {
  let top: Surface | undefined
  for (const surface of course.surfaces) {
    if (z >= surface.zMin && z < surface.zMax && x >= surface.xMin && x < surface.xMax
      && (!top || surface.height >= top.height)) top = surface
  }
  return top
}
