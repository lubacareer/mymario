import type { Rect } from './level'

interface BaseDeck extends Rect {
  id: string
  offset: number
}

export interface Skiff extends BaseDeck {
  kind: 'skiff'
  endX: number
  tripTicks: number
}

export interface ClockLedge extends BaseDeck {
  kind: 'clock'
  openTicks: number
  warningTicks: number
  closedTicks: number
}

export type Deck = Skiff | ClockLedge
export interface DeckFrame extends Rect {
  phase: 'open' | 'warning' | 'retracted'
  ticksRemaining: number
}

/** Sample the same simulation tick for collisions, rider carry, signals and artwork. */
export function deckAt(deck: Deck, ticks: number): DeckFrame {
  const { x, y, w, h } = deck
  if (deck.kind === 'skiff') {
    const phase = (ticks + deck.offset) % (2 * deck.tripTicks)
    const distance = Math.min(phase, 2 * deck.tripTicks - phase) / deck.tripTicks
    return { x: x + (deck.endX - x) * distance, y, w, h,
      phase: 'open', ticksRemaining: deck.tripTicks - phase % deck.tripTicks }
  }
  const retracts = deck.openTicks + deck.warningTicks
  const cycle = retracts + deck.closedTicks
  const phase = (ticks + deck.offset) % cycle
  if (phase < deck.openTicks) return { x, y, w, h, phase: 'open', ticksRemaining: deck.openTicks - phase }
  if (phase < retracts) return { x, y, w, h, phase: 'warning', ticksRemaining: retracts - phase }
  return { x, y, w, h, phase: 'retracted', ticksRemaining: cycle - phase }
}
