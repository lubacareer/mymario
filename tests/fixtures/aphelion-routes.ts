import type { CourseId } from '../../src/aphelion/courses'

export interface FlightTrace {
  steering: [number, number, -1 | 1][]
  jumps: number[]
  accelerate?: [number, number][]
  finishTick: number
}

/** Keyboard and touch input traces at 60 Hz. Holds end immediately before the indicated tick. */
export const routes: Record<CourseId, FlightTrace> = {
  dawn: { steering: [[0, 36, 1]], jumps: [174, 704, 1142], finishTick: 1441 },
  iceglass: { steering: [[0, 36, -1], [1068, 1140, 1]], jumps: [197, 828, 1130], finishTick: 1441 },
  ember: { steering: [[0, 39, 1], [420, 501, -1]], jumps: [226, 863, 1151], finishTick: 1501 },
  aurora: {
    steering: [[0, 30, 1], [451, 511, -1], [846, 906, 1], [1192, 1252, -1]],
    jumps: [212, 648, 998, 1388], finishTick: 1726,
  },
  perihelion: {
    steering: [[0, 30, 1], [330, 390, -1], [685, 745, 1], [1006, 1066, -1], [1351, 1411, 1]],
    accelerate: [[0, 60], [690, 750]], jumps: [193, 422, 820, 1172, 1452], finishTick: 1642,
  },
}

/** Fast lines use the two narrow raised rails in place of the longer service approaches. */
export const fastLines: Record<'aurora' | 'perihelion', FlightTrace> = {
  aurora: {
    steering: [[0, 30, 1], [303, 348, -1], [405, 455, 1], [807, 872, -1]],
    accelerate: [[0, 75]], jumps: [147, 437, 667, 923], finishTick: 1163,
  },
  perihelion: {
    steering: [[0, 30, 1], [313, 373, -1], [548, 608, 1], [923, 983, -1], [1245, 1305, 1]],
    accelerate: [[0, 75], [548, 624]], jumps: [185, 399, 548, 748, 1076, 1338], finishTick: 1515,
  },
}
