import { deckAt, type ClockLedge, type Deck, type Skiff } from './game/decks';

type Paint = CanvasRenderingContext2D;
const DARK = '#182e40';
const BRASS = '#d5a251';
const LAMP = '#fff0ae';

function mooring(ctx: Paint, x: number, y: number, docked: boolean) {
  ctx.fillStyle = DARK;
  ctx.fillRect(x - 1.5, y - 8, 3, 16);
  ctx.beginPath();
  ctx.moveTo(x, y - 13);
  ctx.lineTo(x + 4, y - 8);
  ctx.lineTo(x, y - 3);
  ctx.lineTo(x - 4, y - 8);
  ctx.closePath();
  ctx.fillStyle = docked ? LAMP : BRASS;
  ctx.fill();
  ctx.stroke();
}

function drawTrack(ctx: Paint, deck: Skiff, x: number) {
  const left = deck.x + deck.w / 2;
  const right = deck.endX + deck.w / 2;
  const y = deck.y + deck.h + 12;
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.quadraticCurveTo((left + right) / 2, y + 9, right, y);
  ctx.stroke();
  mooring(ctx, left, y, Math.abs(x - deck.x) < 12);
  mooring(ctx, right, y, Math.abs(x - deck.endX) < 12);
}

// A withdrawing tread keeps its two end sockets. The gap between them is empty.
function drawSockets(ctx: Paint, deck: ClockLedge) {
  ctx.fillStyle = DARK;
  for (const x of [deck.x, deck.x + deck.w - 6]) {
    ctx.fillRect(x, deck.y + 2, 6, 9);
    ctx.fillStyle = BRASS;
    ctx.fillRect(x + 1, deck.y + 3, 4, 2);
    ctx.fillStyle = DARK;
  }
}

function drawCountdown(ctx: Paint, deck: ClockLedge, ticksRemaining: number) {
  const center = deck.x + deck.w / 2;
  const panelY = deck.y + 3;
  ctx.fillStyle = DARK;
  ctx.fillRect(center - 13, panelY, 26, 8);
  const lit = Math.ceil(3 * ticksRemaining / deck.warningTicks);
  for (let i = 0; i < lit; i++) {
    ctx.fillStyle = LAMP;
    ctx.fillRect(center - 10 + i * 7, panelY + 2, 5, 4);
  }
  // Large chevrons and a shrinking three-bar dial signal the approaching gap.
  ctx.strokeStyle = '#fff0b5';
  ctx.lineWidth = 2;
  for (const sign of [-1, 1]) {
    const x = center + sign * (deck.w / 2 - 18);
    ctx.beginPath();
    ctx.moveTo(x - sign * 4, panelY);
    ctx.lineTo(x, panelY + 4);
    ctx.lineTo(x - sign * 4, panelY + 8);
    ctx.stroke();
  }
}

export function drawDistrictDeck(ctx: Paint, art: HTMLImageElement, deck: Deck, ticks: number) {
  const frame = deckAt(deck, ticks);
  if (deck.kind === 'skiff') drawTrack(ctx, deck, frame.x);
  if (frame.phase === 'retracted' && deck.kind === 'clock') {
    drawSockets(ctx, deck);
    return;
  }
  const height = frame.w * art.height / art.width;
  // The walking surface is inset just below the little finials at either end.
  ctx.drawImage(art, frame.x, frame.y - 1, frame.w, height);
  ctx.fillStyle = frame.phase === 'warning' ? '#ffbc5a' : '#fbe5ae';
  ctx.fillRect(frame.x, frame.y, frame.w, 1.6);
  if (frame.phase === 'warning' && deck.kind === 'clock') drawCountdown(ctx, deck, frame.ticksRemaining);
}

export function drawDistrictFlag(ctx: Paint, x: number, ground: number, checkedIn: boolean, time: number) {
  ctx.strokeStyle = DARK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, ground);
  ctx.lineTo(x, ground - 44);
  ctx.stroke();
  const top = ground - 41;
  const lift = checkedIn ? -3 : 0;
  const end = top + 3 + lift + Math.sin(time * 2) * 1.8;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + 7, top + 1);
  ctx.lineTo(x + 29, end);
  ctx.lineTo(x + 23, end + 5);
  ctx.lineTo(x + 28, end + 9);
  ctx.lineTo(x, top + 13);
  ctx.closePath();
  ctx.fillStyle = checkedIn ? '#39ac9a' : '#df714f';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = LAMP;
  ctx.fillRect(x + 3, top + 4, 9, 6);
  ctx.beginPath();
  ctx.moveTo(x + 3, top + 4);
  ctx.lineTo(x + 7.5, top + 7);
  ctx.lineTo(x + 12, top + 4);
  ctx.stroke();
}
