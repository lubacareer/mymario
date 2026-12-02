export interface DeliveryInput {
  tick: number
  direction: -1 | 0 | 1
  jump: boolean
}

/** Ordinary held controls. A jump pair gives the first pressed and released ticks. */
function runningJumps(intervals: readonly [number, number][]): DeliveryInput[] {
  const trace: DeliveryInput[] = [{ tick: 0, direction: 1, jump: false }]
  for (const [press, release] of intervals) {
    trace.push({ tick: press, direction: 1, jump: true }, { tick: release, direction: 1, jump: false })
  }
  return trace
}

export const expansionRoutes = {
  morning: {
    trace: runningJumps([[45, 80], [121, 156], [230, 265], [341, 376], [431, 466], [477, 512],
      [591, 626], [643, 678], [706, 741], [783, 818], [833, 868]]),
    finishTick: 878,
  },
  viaduct: {
    trace: runningJumps([[72, 107], [160, 168], [216, 251], [422, 459], [470, 507], [584, 619]]),
    finishTick: 693,
  },
  clocktower: {
    trace: runningJumps([[84, 116], [141, 173], [310, 342], [416, 446], [487, 523], [544, 579], [605, 640]]),
    finishTick: 762,
  },
}

/** Stay aboard each skiff through its crossing. At the clocktower, wait for the low bell step. */
export const lowerRoutes: Record<'viaduct' | 'clocktower', { trace: DeliveryInput[]; finishTick: number }> = {
  viaduct: {
    trace: [
      ...runningJumps([[72, 104], [165, 197]]),
      { tick: 210, direction: 0, jump: false }, { tick: 338, direction: 1, jump: false },
      { tick: 469, direction: 1, jump: true }, { tick: 501, direction: 1, jump: false },
      { tick: 518, direction: 0, jump: false }, { tick: 644, direction: 1, jump: false },
      { tick: 657, direction: 1, jump: true }, { tick: 675, direction: 1, jump: false },
      { tick: 729, direction: 1, jump: true }, { tick: 761, direction: 1, jump: false },
    ],
    finishTick: 835,
  },
  clocktower: {
    trace: [
      ...runningJumps([[84, 116], [141, 173], [310, 342], [416, 446], [487, 523], [541, 545]]),
      { tick: 595, direction: 0, jump: false }, { tick: 694, direction: 1, jump: false },
      { tick: 701, direction: 1, jump: true }, { tick: 712, direction: 1, jump: false },
      { tick: 760, direction: 1, jump: true }, { tick: 791, direction: 1, jump: false },
    ],
    finishTick: 862,
  },
}
