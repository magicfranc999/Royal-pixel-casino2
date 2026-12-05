import { StationId } from '../types/casino';

/**
 * Hand-built 90s VGA-style furniture for every casino station.
 * Everything is drawn on the 1px grid with a fixed light source (top-left),
 * 3-tone shading and 2x2 dithering for fabric/felt.
 */

type Ctx = CanvasRenderingContext2D;

const INK = '#0C0306';

function px(ctx: Ctx, x: number, y: number, w: number, h: number, c: string): void {
  ctx.fillStyle = c;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

function bevel(ctx: Ctx, x: number, y: number, w: number, h: number, hi: string, lo: string): void {
  px(ctx, x, y, w, 1, hi);
  px(ctx, x, y, 1, h, hi);
  px(ctx, x, y + h - 1, w, 1, lo);
  px(ctx, x + w - 1, y, 1, h, lo);
}

/** Solid block with ink outline, bevel and optional dither (2x2 checker of `dither`). */
function block(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  hi: string,
  lo: string,
  dither?: string
): void {
  px(ctx, x - 1, y - 1, w + 2, h + 2, INK);
  px(ctx, x, y, w, h, base);
  if (dither) {
    ctx.fillStyle = dither;
    for (let yy = 0; yy < h; yy++) for (let xx = (yy & 1); xx < w; xx += 2) ctx.fillRect(x + xx, y + yy, 1, 1);
  }
  bevel(ctx, x, y, w, h, hi, lo);
}

function ellipse(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, c: string): void {
  ctx.fillStyle = c;
  for (let dy = -ry; dy <= ry; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), half * 2, 1);
  }
}

/** Ellipse with ink outline, rim highlight, and optional dither fill. */
function ovalSlab(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  base: string,
  hi: string,
  lo: string,
  dither?: string
): void {
  ellipse(ctx, cx, cy, rx + 1, ry + 1, INK);
  ellipse(ctx, cx, cy, rx, ry, lo);
  ellipse(ctx, cx - 1, cy - 1, rx - 1, ry - 1, base);
  // top-left highlight arc
  ctx.fillStyle = hi;
  for (let dy = -ry; dy <= -ry * 0.55; dy++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
    ctx.fillRect(Math.round(cx - half) + 1, Math.round(cy + dy), 2, 1);
  }
  if (dither) {
    ctx.fillStyle = dither;
    for (let dy = -ry + 2; dy <= ry - 2; dy++) {
      const half = Math.round((rx - 2) * Math.sqrt(Math.max(0, 1 - (dy * dy) / (ry * ry))));
      for (let dx = -half; dx < half; dx++) {
        if (((dx + dy) & 1) === 0) ctx.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
      }
    }
  }
}

function card(ctx: Ctx, x: number, y: number, face: 'down' | 'red' | 'black', glyph = true): void {
  px(ctx, x - 1, y - 1, 12, 17, INK);
  if (face === 'down') {
    px(ctx, x, y, 10, 15, '#1D4ED8');
    px(ctx, x + 1, y + 1, 8, 13, '#3B82F6');
    for (let i = 0; i < 13; i += 2) px(ctx, x + 1 + (i % 4), y + 1 + i, 2, 1, '#93C5FD');
    bevel(ctx, x, y, 10, 15, '#BFDBFE', '#1E3A8A');
  } else {
    px(ctx, x, y, 10, 15, '#FFFDF5');
    bevel(ctx, x, y, 10, 15, '#FFFFFF', '#B8A98A');
    const c = face === 'red' ? '#C81E1E' : '#14101C';
    px(ctx, x + 1, y + 1, 3, 1, c);
    px(ctx, x + 1, y + 2, 1, 2, c);
    if (glyph) {
      // tiny pip (diamond for red, club-ish blob for black)
      px(ctx, x + 4, y + 6, 2, 4, c);
      px(ctx, x + 3, y + 7, 4, 2, c);
      if (face === 'black') px(ctx, x + 4, y + 10, 2, 2, c);
    }
    px(ctx, x + 6, y + 13, 3, 1, c);
  }
}

function chip(ctx: Ctx, x: number, y: number, c: string, hi: string): void {
  px(ctx, x - 1, y - 1, 8, 7, INK);
  px(ctx, x, y, 6, 4, c);
  px(ctx, x, y, 6, 1, hi);
  px(ctx, x + 1, y + 1, 1, 2, '#FFFFFF');
  px(ctx, x + 4, y + 1, 1, 2, '#FFFFFF');
  px(ctx, x, y + 3, 6, 1, 'rgba(0,0,0,0.35)');
}

function chipStack(ctx: Ctx, x: number, y: number, n: number, c: string, hi: string): void {
  for (let i = 0; i < n; i++) chip(ctx, x, y - i * 2, c, hi);
}

function feltBase(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, hi: string, lo: string): void {
  px(ctx, x, y, w, h, base);
  ctx.fillStyle = lo;
  for (let yy = 0; yy < h; yy++) for (let xx = yy & 1; xx < w; xx += 2) ctx.fillRect(x + xx, y + yy, 1, 1);
  px(ctx, x, y, w, 1, hi);
  px(ctx, x, y, 1, h, hi);
}

function bulb(ctx: Ctx, x: number, y: number, on: boolean, c = '#FACC15'): void {
  px(ctx, x, y, 3, 3, on ? c : '#5B4308');
  if (on) px(ctx, x, y, 1, 1, '#FFFFFF');
  px(ctx, x - 1, y - 1, 5, 5, on ? 'rgba(250,204,21,0.25)' : 'rgba(0,0,0,0)');
}

/* ------------------------------------------------------------------ */
/* Individual stations                                                */
/* ------------------------------------------------------------------ */

function drawSlots(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  const blink = Math.floor(t / 280) % 4;
  const count = 3;
  const mw = 32;
  const gap = Math.floor((w - mw * count) / (count + 1));
  for (let i = 0; i < count; i++) {
    const mx = x + gap + i * (mw + gap);
    // cabinet
    block(ctx, mx, y + 3, mw, h - 5, '#B91C1C', '#F87171', '#7F1D1D', '#A31616');
    // chrome side rails
    px(ctx, mx + 1, y + 6, 2, h - 12, '#E5E7EB');
    px(ctx, mx + mw - 3, y + 6, 2, h - 12, '#6B7280');
    // marquee
    px(ctx, mx + 3, y + 5, mw - 6, 7, '#1F1130');
    bevel(ctx, mx + 3, y + 5, mw - 6, 7, '#6B7280', '#000');
    for (let b = 0; b < 5; b++) bulb(ctx, mx + 5 + b * 5, y + 7, (b + blink) % 2 === 0, b % 2 ? '#FACC15' : '#F87171');
    // reel window (sunken)
    px(ctx, mx + 4, y + 14, mw - 8, 14, '#0C0306');
    px(ctx, mx + 5, y + 15, mw - 10, 12, '#FFFBEB');
    px(ctx, mx + 5, y + 15, mw - 10, 1, '#B8A98A');
    for (let r = 0; r < 3; r++) {
      const rx = mx + 6 + r * 7;
      px(ctx, rx + 6, y + 15, 1, 12, '#B8A98A');
      const sym = (Math.floor(t / 650) + i + r * 2) % 4;
      const sy = y + 18;
      if (sym === 0) {
        // cherry
        px(ctx, rx + 1, sy + 3, 2, 2, '#DC2626');
        px(ctx, rx + 3, sy + 4, 2, 2, '#DC2626');
        px(ctx, rx + 2, sy, 1, 3, '#15803D');
        px(ctx, rx + 1, sy + 3, 1, 1, '#FCA5A5');
      } else if (sym === 1) {
        // lucky 7
        px(ctx, rx, sy, 5, 1, '#DC2626');
        px(ctx, rx + 3, sy + 1, 2, 2, '#DC2626');
        px(ctx, rx + 2, sy + 3, 2, 3, '#DC2626');
      } else if (sym === 2) {
        // BAR
        px(ctx, rx, sy + 1, 5, 4, '#111827');
        px(ctx, rx + 1, sy + 2, 3, 1, '#F9FAFB');
      } else {
        // diamond
        px(ctx, rx + 2, sy, 1, 1, '#06B6D4');
        px(ctx, rx + 1, sy + 1, 3, 1, '#22D3EE');
        px(ctx, rx, sy + 2, 5, 2, '#06B6D4');
        px(ctx, rx + 1, sy + 4, 3, 1, '#0891B2');
        px(ctx, rx + 2, sy + 5, 1, 1, '#0E7490');
      }
    }
    // payout tray + coin glint
    px(ctx, mx + 6, y + h - 9, mw - 12, 4, '#0C0306');
    px(ctx, mx + 7, y + h - 8, mw - 14, 2, '#6B7280');
    if (Math.floor(t / 400 + i) % 5 === 0) px(ctx, mx + 12, y + h - 8, 2, 1, '#FEF08A');
    // lever
    px(ctx, mx + mw + 1, y + 14, 2, 14, '#9CA3AF');
    px(ctx, mx + mw, y + 11, 4, 4, '#EF4444');
    px(ctx, mx + mw, y + 11, 1, 1, '#FECACA');
  }
}

function drawHighLow(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  ovalSlab(ctx, x + w / 2, y + h / 2, w / 2 - 2, h / 2 - 3, '#7F1D1D', '#EF4444', '#450A0A', '#6E1818');
  ovalSlab(ctx, x + w / 2, y + h / 2, w / 2 - 8, h / 2 - 9, '#B91C1C', '#F87171', '#7F1D1D', '#A31616');
  // gold inlay ring
  ctx.strokeStyle = '#E3B341';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 13.5, y + 15.5, w - 27, h - 31);
  // up / down arrows
  px(ctx, x + 18, y + h / 2 - 3, 1, 1, '#FEF08A');
  px(ctx, x + 17, y + h / 2 - 2, 3, 1, '#FEF08A');
  px(ctx, x + 16, y + h / 2 - 1, 5, 1, '#FEF08A');
  px(ctx, x + w - 21, y + h / 2 + 2, 5, 1, '#FEF08A');
  px(ctx, x + w - 20, y + h / 2 + 3, 3, 1, '#FEF08A');
  px(ctx, x + w - 19, y + h / 2 + 4, 1, 1, '#FEF08A');
  // two cards (left face up, right face down, slightly flipping)
  card(ctx, x + w / 2 - 15, y + h / 2 - 8, 'red');
  const flip = Math.floor(t / 900) % 2 === 0;
  card(ctx, x + w / 2 + 5, y + h / 2 - 8, flip ? 'down' : 'black');
  chipStack(ctx, x + 6, y + h - 12, 3, '#F59E0B', '#FDE68A');
  chipStack(ctx, x + w - 14, y + 18, 2, '#2563EB', '#93C5FD');
}

function drawBlackjack(ctx: Ctx, x: number, y: number, w: number, h: number, _t: number): void {
  // D-shaped table: straight edge on top (dealer side), arc at bottom
  block(ctx, x + 2, y + 3, w - 4, h / 2, '#5B2A0E', '#9A5A2B', '#2C1305');
  ellipse(ctx, x + w / 2, y + h / 2 + 2, w / 2 - 1, h / 2 - 2, INK);
  ellipse(ctx, x + w / 2, y + h / 2 + 2, w / 2 - 2, h / 2 - 3, '#5B2A0E');
  ellipse(ctx, x + w / 2 - 1, y + h / 2 + 1, w / 2 - 4, h / 2 - 5, '#8A4A1F');
  feltBase(ctx, x + 8, y + 8, w - 16, h / 2 - 2, '#0B6B47', '#16A06A', '#095A3C');
  ellipse(ctx, x + w / 2, y + h / 2 + 2, w / 2 - 8, h / 2 - 9, '#0B6B47');
  ctx.fillStyle = '#095A3C';
  for (let yy = y + 20; yy < y + h - 8; yy++) for (let xx = x + 12 + (yy & 1); xx < x + w - 12; xx += 2) ctx.fillRect(xx, yy, 1, 1);
  // "21" arc line + betting circles
  px(ctx, x + 20, y + 21, w - 40, 1, '#E3B341');
  for (let i = 0; i < 3; i++) {
    const cx = x + 22 + i * ((w - 44) / 2);
    ellipse(ctx, cx, y + h - 17, 6, 4, '#E3B341');
    ellipse(ctx, cx, y + h - 17, 5, 3, '#0B6B47');
  }
  // dealer cards + chip rack
  card(ctx, x + w / 2 - 12, y + 9, 'down');
  card(ctx, x + w / 2 + 2, y + 10, 'black');
  px(ctx, x + w - 30, y + 8, 22, 6, '#1F2937');
  bevel(ctx, x + w - 30, y + 8, 22, 6, '#6B7280', '#000');
  ['#DC2626', '#2563EB', '#16A34A', '#111827'].forEach((c, i) => px(ctx, x + w - 28 + i * 5, y + 9, 4, 4, c));
  chipStack(ctx, x + 22, y + h - 14, 2, '#DC2626', '#FCA5A5');
  chipStack(ctx, x + w / 2 - 2, y + h - 14, 3, '#16A34A', '#86EFAC');
}

function drawCashier(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  // back wall + clerk
  px(ctx, x, y, w, h, INK);
  block(ctx, x + 2, y + 2, w - 4, h - 4, '#5A3114', '#A8662F', '#2B1407');
  px(ctx, x + 6, y + 5, w - 12, 20, '#14100C');
  bevel(ctx, x + 6, y + 5, w - 12, 20, '#000', '#7C5313');
  // clerk (head, vest, green visor)
  const cx = x + w / 2;
  const blinkEye = Math.floor(t / 2400) % 5 === 0;
  px(ctx, cx - 5, y + 9, 10, 9, '#F5C49E');
  px(ctx, cx - 5, y + 9, 10, 2, '#16A34A');
  px(ctx, cx - 6, y + 10, 12, 1, '#15803D');
  px(ctx, cx - 3, y + 13, 2, blinkEye ? 1 : 2, '#1A1110');
  px(ctx, cx + 1, y + 13, 2, blinkEye ? 1 : 2, '#1A1110');
  px(ctx, cx - 1, y + 16, 3, 1, '#B45F3C');
  px(ctx, cx - 7, y + 18, 14, 7, '#E5E7EB');
  px(ctx, cx - 7, y + 18, 3, 7, '#1E3A8A');
  px(ctx, cx + 4, y + 18, 3, 7, '#1E3A8A');
  px(ctx, cx - 1, y + 19, 2, 4, '#DC2626');
  // brass cage bars
  for (let bx = x + 8; bx < x + w - 8; bx += 8) {
    px(ctx, bx, y + 5, 2, 20, '#E3B341');
    px(ctx, bx, y + 5, 1, 20, '#FEF08A');
  }
  px(ctx, x + 6, y + 5, w - 12, 2, '#E3B341');
  // marquee sign
  px(ctx, x + w / 2 - 14, y, 28, 6, '#14100C');
  bevel(ctx, x + w / 2 - 14, y, 28, 6, '#E3B341', '#7C5313');
  px(ctx, x + w / 2 - 2, y + 1, 4, 1, '#FACC15');
  px(ctx, x + w / 2 - 3, y + 2, 4, 1, '#FACC15');
  px(ctx, x + w / 2 - 1, y + 3, 4, 1, '#FACC15');
  px(ctx, x + w / 2 - 3, y + 4, 4, 1, '#FACC15');
  // counter top with cash drawers, coins, register
  block(ctx, x + 4, y + 27, w - 8, h - 31, '#7A4219', '#C07A3A', '#3D1D08');
  px(ctx, x + 10, y + 31, 22, 8, '#16A34A');
  px(ctx, x + 10, y + 31, 22, 1, '#4ADE80');
  px(ctx, x + 12, y + 33, 18, 1, '#14532D');
  chipStack(ctx, x + w - 28, y + 38, 3, '#FACC15', '#FEF9C3');
  chipStack(ctx, x + w - 20, y + 38, 2, '#FACC15', '#FEF9C3');
  px(ctx, x + w / 2 - 6, y + 30, 12, 8, '#374151');
  bevel(ctx, x + w / 2 - 6, y + 30, 12, 8, '#9CA3AF', '#111827');
  px(ctx, x + w / 2 - 4, y + 31, 8, 3, '#86EFAC');
}

function drawRoulette(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  block(ctx, x + 1, y + 4, w - 2, h - 8, '#5B2A0E', '#9A5A2B', '#2C1305');
  feltBase(ctx, x + 6, y + 9, w - 12, h - 18, '#0B6B47', '#16A06A', '#095A3C');
  // wheel
  const wx = x + 34;
  const wy = y + h / 2;
  ellipse(ctx, wx, wy, 27, 27, INK);
  ellipse(ctx, wx, wy, 26, 26, '#7C5313');
  ellipse(ctx, wx - 1, wy - 1, 25, 25, '#E3B341');
  ellipse(ctx, wx, wy, 22, 22, '#2B1407');
  // 16 numbered pockets (alternating red/black), drawn as radial dots
  const rot = t / 1800;
  for (let i = 0; i < 24; i++) {
    const a = rot + (i / 24) * Math.PI * 2;
    for (let r = 12; r <= 20; r++) {
      const col = i === 0 ? '#16A34A' : i % 2 ? '#DC2626' : '#111827';
      px(ctx, wx + Math.cos(a) * r, wy + Math.sin(a) * r, 2, 2, col);
    }
    px(ctx, wx + Math.cos(a + 0.13) * 21, wy + Math.sin(a + 0.13) * 21, 1, 1, '#FEF08A');
  }
  ellipse(ctx, wx, wy, 11, 11, '#7C5313');
  ellipse(ctx, wx - 1, wy - 1, 9, 9, '#E3B341');
  ellipse(ctx, wx, wy, 4, 4, '#FEF08A');
  px(ctx, wx - 1, wy - 6, 2, 12, '#FEF08A');
  px(ctx, wx - 6, wy - 1, 12, 2, '#FEF08A');
  // ball orbit (counter-rotating, wobbling)
  const ba = -t / 330;
  const br = 17 + Math.sin(t / 600) * 2;
  px(ctx, wx + Math.cos(ba) * br - 1, wy + Math.sin(ba) * br - 1, 3, 3, '#FFFFFF');
  px(ctx, wx + Math.cos(ba) * br - 1, wy + Math.sin(ba) * br - 1, 1, 1, '#E5E7EB');
  // betting layout (0 + 3x6 numbers)
  const gx0 = x + 68;
  const gy0 = y + 14;
  px(ctx, gx0 - 6, gy0, 5, 3 * 14, '#16A34A');
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 6; c++) {
      const red = (r * 6 + c) % 2 === 0;
      px(ctx, gx0 + c * 9, gy0 + r * 14, 8, 13, red ? '#DC2626' : '#111827');
      px(ctx, gx0 + c * 9, gy0 + r * 14, 8, 1, red ? '#F87171' : '#374151');
      px(ctx, gx0 + c * 9 + 3, gy0 + r * 14 + 5, 2, 3, '#FFFFFF');
    }
  }
  chipStack(ctx, gx0 + 12, gy0 + 12, 2, '#2563EB', '#93C5FD');
  chipStack(ctx, gx0 + 33, gy0 + 26, 3, '#FACC15', '#FEF9C3');
  chipStack(ctx, gx0 + 48, gy0 + 6, 1, '#DC2626', '#FCA5A5');
}

function drawHorseRacing(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  block(ctx, x, y + 2, w, h - 4, '#3F2312', '#7A4A28', '#1E0F07');
  // monitor
  px(ctx, x + 5, y + 6, w - 10, h - 22, INK);
  px(ctx, x + 6, y + 7, w - 12, h - 24, '#0F5A38');
  ctx.fillStyle = '#0B4A2E';
  for (let yy = y + 7; yy < y + h - 17; yy++) for (let xx = x + 6 + (yy & 1); xx < x + w - 6; xx += 4) ctx.fillRect(xx, yy, 2, 1);
  const laneH = 9;
  const horseColors = [
    ['#FACC15', '#B45309'],
    ['#EF4444', '#7F1D1D'],
    ['#38BDF8', '#075985'],
  ];
  for (let l = 0; l < 3; l++) {
    const ly = y + 9 + l * laneH;
    px(ctx, x + 7, ly + laneH - 1, w - 14, 1, '#FFFFFF');
    const span = w - 46;
    const hx = x + 12 + (Math.floor(t / 55 * (1 + l * 0.18) + l * 31) % span);
    const gallop = Math.floor(t / 110 + l) % 2;
    const [jc, hc] = horseColors[l];
    // body
    px(ctx, hx, ly + 2, 9, 4, '#8B5A2B');
    px(ctx, hx, ly + 2, 9, 1, '#C08A52');
    // head & mane
    px(ctx, hx + 8, ly + 1, 3, 3, '#8B5A2B');
    px(ctx, hx + 7, ly + 1, 1, 3, '#2B1407');
    px(ctx, hx + 10, ly + 2, 1, 1, '#FFFFFF');
    // jockey
    px(ctx, hx + 3, ly - 1, 3, 3, jc);
    px(ctx, hx + 4, ly - 2, 2, 1, hc);
    // legs gallop
    px(ctx, hx + (gallop ? 0 : 1), ly + 6, 1, 2, '#5C3A1A');
    px(ctx, hx + (gallop ? 3 : 2), ly + 6, 1, 2, '#5C3A1A');
    px(ctx, hx + (gallop ? 6 : 7), ly + 6, 1, 2, '#5C3A1A');
    px(ctx, hx + (gallop ? 8 : 6), ly + 6, 1, 2, '#5C3A1A');
  }
  // checkered finish line
  for (let i = 0; i < 12; i++) px(ctx, x + w - 15 + (i & 1) * 2, y + 7 + i * 2, 2, 2, i % 2 ? '#FFFFFF' : '#111827');
  // tote board + counter
  block(ctx, x + 6, y + h - 14, w - 12, 8, '#7A4219', '#C07A3A', '#3D1D08');
  for (let i = 0; i < 6; i++) {
    px(ctx, x + 12 + i * 22, y + h - 12, 14, 4, '#0C0306');
    px(ctx, x + 14 + i * 22, y + h - 11, 2, 2, Math.floor(t / 500 + i) % 3 === 0 ? '#FACC15' : '#EF4444');
    px(ctx, x + 18 + i * 22, y + h - 11, 6, 2, '#16A34A');
  }
}

function drawPoker(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2 + 1;
  // seats (stools) around the oval
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const sx = cx + Math.cos(a) * (w / 2 - 1);
    const sy = cy + Math.sin(a) * (h / 2 - 1);
    if (sy > y + 6) {
      ellipse(ctx, sx, sy, 5, 3, INK);
      ellipse(ctx, sx, sy, 4, 2, '#7F1D1D');
      px(ctx, sx - 2, sy - 2, 3, 1, '#EF4444');
    }
  }
  ovalSlab(ctx, cx, cy, w / 2 - 8, h / 2 - 6, '#5B2A0E', '#9A5A2B', '#2C1305');
  ovalSlab(ctx, cx, cy, w / 2 - 12, h / 2 - 10, '#0B6B47', '#16A06A', '#095A3C', '#095A3C');
  // inner betting line
  ctx.strokeStyle = '#E3B341';
  ctx.lineWidth = 1;
  ctx.strokeRect(cx - 32.5, cy - 11.5, 65, 23);
  // community cards: flop(3) face up, turn/river reveal cycling
  const reveal = 3 + (Math.floor(t / 1600) % 3);
  for (let i = 0; i < 5; i++) {
    const face = i < reveal ? (i % 2 ? 'black' : 'red') : 'down';
    card(ctx, cx - 31 + i * 13, cy - 7, face);
  }
  chipStack(ctx, cx - 4, cy + 20, 3, '#DC2626', '#FCA5A5');
  chipStack(ctx, cx + 4, cy + 21, 2, '#2563EB', '#93C5FD');
  // dealer button
  ellipse(ctx, cx + 36, cy + 14, 4, 3, INK);
  ellipse(ctx, cx + 36, cy + 14, 3, 2, '#F9FAFB');
  px(ctx, cx + 35, cy + 13, 2, 1, '#111827');
}

function drawTruco(ctx: Ctx, x: number, y: number, w: number, h: number, t: number): void {
  block(ctx, x + 2, y + 3, w - 4, h - 6, '#4A2511', '#8A5A2B', '#23110A');
  // oak grain
  for (let i = 0; i < 14; i++) px(ctx, x + 6 + ((i * 37) % (w - 14)), y + 5 + ((i * 11) % 3), 6, 1, '#5E3418');
  feltBase(ctx, x + 9, y + 10, w - 18, h - 20, '#0B6FA8', '#38A8E0', '#095A8A');
  // sun-of-May inlay
  const cx = x + w / 2;
  const cy = y + h / 2 + 1;
  ellipse(ctx, cx, cy, 9, 9, '#FACC15');
  ellipse(ctx, cx, cy, 6, 6, '#FDE68A');
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t / 8000;
    px(ctx, cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, 2, 2, '#FACC15');
  }
  // Spanish-deck cards (espada, oro, copa, basto)
  const spanish = (cxx: number, cyy: number, kind: number) => {
    px(ctx, cxx - 1, cyy - 1, 14, 21, INK);
    px(ctx, cxx, cyy, 12, 19, '#FEF3C7');
    bevel(ctx, cxx, cyy, 12, 19, '#FFFFFF', '#C9B27A');
    if (kind === 0) {
      px(ctx, cxx + 5, cyy + 3, 2, 10, '#0284C7');
      px(ctx, cxx + 3, cyy + 12, 6, 1, '#CA8A04');
      px(ctx, cxx + 5, cyy + 13, 2, 3, '#7C2D12');
    } else if (kind === 1) {
      ellipse(ctx, cxx + 6, cyy + 9, 4, 4, '#CA8A04');
      ellipse(ctx, cxx + 6, cyy + 9, 2, 2, '#FDE047');
    } else if (kind === 2) {
      px(ctx, cxx + 3, cyy + 4, 6, 5, '#B91C1C');
      px(ctx, cxx + 5, cyy + 9, 2, 4, '#7F1D1D');
      px(ctx, cxx + 3, cyy + 13, 6, 1, '#7F1D1D');
    } else {
      px(ctx, cxx + 5, cyy + 3, 3, 12, '#15803D');
      px(ctx, cxx + 4, cyy + 6, 1, 2, '#15803D');
      px(ctx, cxx + 8, cyy + 9, 1, 2, '#15803D');
    }
  };
  const k0 = Math.floor(t / 2500) % 4;
  spanish(cx - 36, cy - 10, k0);
  spanish(cx - 22, cy - 9, (k0 + 1) % 4);
  spanish(cx + 12, cy - 9, (k0 + 2) % 4);
  spanish(cx + 26, cy - 10, (k0 + 3) % 4);
  // porotos (score beans) + mate & termo
  for (let i = 0; i < 5; i++) px(ctx, x + 14 + i * 3, y + h - 14, 2, 2, '#F5F5DC');
  // mate gourd
  ellipse(ctx, x + w - 22, y + 20, 5, 5, INK);
  ellipse(ctx, x + w - 22, y + 20, 4, 4, '#8A5A2B');
  px(ctx, x + w - 24, y + 17, 3, 1, '#C08A52');
  px(ctx, x + w - 23, y + 18, 2, 2, '#15803D');
  px(ctx, x + w - 21, y + 12, 1, 7, '#E5E7EB');
  px(ctx, x + w - 22, y + 11, 3, 1, '#9CA3AF');
  // termo
  px(ctx, x + w - 14, y + 15, 5, 12, INK);
  px(ctx, x + w - 13, y + 16, 3, 10, '#9CA3AF');
  px(ctx, x + w - 13, y + 16, 1, 10, '#F3F4F6');
  px(ctx, x + w - 13, y + 14, 3, 2, '#DC2626');
  // steam from mate
  if (Math.floor(t / 400) % 3 !== 0) px(ctx, x + w - 24 + (Math.floor(t / 400) % 2) * 2, y + 14, 1, 2, 'rgba(255,255,255,0.55)');
}

export function drawStationArt(
  ctx: Ctx,
  id: StationId,
  x: number,
  y: number,
  w: number,
  h: number,
  timeMs: number
): void {
  switch (id) {
    case 'slots':
      return drawSlots(ctx, x, y, w, h, timeMs);
    case 'high_low':
      return drawHighLow(ctx, x, y, w, h, timeMs);
    case 'blackjack':
      return drawBlackjack(ctx, x, y, w, h, timeMs);
    case 'cashier':
      return drawCashier(ctx, x, y, w, h, timeMs);
    case 'roulette':
      return drawRoulette(ctx, x, y, w, h, timeMs);
    case 'horse_racing':
      return drawHorseRacing(ctx, x, y, w, h, timeMs);
    case 'poker':
      return drawPoker(ctx, x, y, w, h, timeMs);
    case 'truco':
      return drawTruco(ctx, x, y, w, h, timeMs);
  }
}
