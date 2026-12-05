import { CASINO_STATIONS, StationDefinition } from './GameRegistry';
import { StationId } from '../types/casino';
import { drawStationArt } from './stationArt';

export const TILE_SIZE = 16;
export const MAP_COLS = 44;
export const MAP_ROWS = 26;
export const LOGICAL_WIDTH = MAP_COLS * TILE_SIZE; // 704px
export const LOGICAL_HEIGHT = MAP_ROWS * TILE_SIZE; // 416px

export interface RectCollider {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'wall' | 'prop' | 'station';
  stationId?: StationId;
}

interface DecorativePalm {
  tileX: number;
  tileY: number;
}

const DECORATIVE_PALMS: DecorativePalm[] = [
  { tileX: 1, tileY: 2 },
  { tileX: 11, tileY: 2 },
  { tileX: 20, tileY: 2 },
  { tileX: 31, tileY: 2 },
  { tileX: 1, tileY: 22 },
  { tileX: 14, tileY: 22 },
  { tileX: 28, tileY: 22 },
  { tileX: 41, tileY: 22 },
];

export function buildMapColliders(): RectCollider[] {
  const colliders: RectCollider[] = [
    // Top mahogany wall (2 tiles tall)
    { x: 0, y: 0, w: LOGICAL_WIDTH, h: TILE_SIZE * 2, kind: 'wall' },
    // Bottom wall left & right of grand entrance
    { x: 0, y: (MAP_ROWS - 1) * TILE_SIZE, w: LOGICAL_WIDTH, h: TILE_SIZE, kind: 'wall' },
    // Left wall
    { x: 0, y: 0, w: TILE_SIZE, h: LOGICAL_HEIGHT, kind: 'wall' },
    // Right wall
    { x: (MAP_COLS - 1) * TILE_SIZE, y: 0, w: TILE_SIZE, h: LOGICAL_HEIGHT, kind: 'wall' },
  ];

  // Add station table/machine colliders
  for (const st of CASINO_STATIONS) {
    colliders.push({
      x: st.tileX * TILE_SIZE + 2,
      y: st.tileY * TILE_SIZE + 2,
      w: st.tileW * TILE_SIZE - 4,
      h: st.tileH * TILE_SIZE - 4,
      kind: 'station',
      stationId: st.id,
    });
  }

  // Decorative palms
  for (const palm of DECORATIVE_PALMS) {
    colliders.push({
      x: palm.tileX * TILE_SIZE + 2,
      y: palm.tileY * TILE_SIZE + 4,
      w: TILE_SIZE * 2 - 4,
      h: TILE_SIZE + 8,
      kind: 'prop',
    });
  }

  return colliders;
}

const MAP_COLLIDERS = buildMapColliders();

function circleIntersectsRect(cx: number, cy: number, r: number, rect: RectCollider): boolean {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

/**
 * Smooth axis-separated collision resolution so players slide cleanly along walls and tables.
 */
export function resolveMovementCollision(
  curX: number,
  curY: number,
  nextX: number,
  nextY: number,
  radius = 6
): { x: number; y: number } {
  let finalX = nextX;
  let finalY = nextY;

  // Test X axis first
  for (const rect of MAP_COLLIDERS) {
    if (circleIntersectsRect(finalX, curY, radius, rect)) {
      finalX = curX;
      break;
    }
  }

  // Test Y axis with resolved X
  for (const rect of MAP_COLLIDERS) {
    if (circleIntersectsRect(finalX, finalY, radius, rect)) {
      finalY = curY;
      break;
    }
  }

  finalX = Math.max(TILE_SIZE + radius, Math.min(LOGICAL_WIDTH - TILE_SIZE - radius, finalX));
  finalY = Math.max(TILE_SIZE * 2 + radius, Math.min(LOGICAL_HEIGHT - TILE_SIZE - radius, finalY));

  return { x: finalX, y: finalY };
}

export function findNearbyStation(x: number, y: number): StationDefinition | null {
  let closest: StationDefinition | null = null;
  let bestDist = Infinity;

  for (const st of CASINO_STATIONS) {
    const rx = st.tileX * TILE_SIZE;
    const ry = st.tileY * TILE_SIZE;
    const rw = st.tileW * TILE_SIZE;
    const rh = st.tileH * TILE_SIZE;

    const closestX = Math.max(rx, Math.min(x, rx + rw));
    const closestY = Math.max(ry, Math.min(y, ry + rh));
    const dx = x - closestX;
    const dy = y - closestY;
    const dist = Math.hypot(dx, dy);

    if (dist <= st.interactPaddingPx && dist < bestDist) {
      bestDist = dist;
      closest = st;
    }
  }

  return closest;
}

/** Deterministic PRNG so the pre-rendered floor looks identical on every device. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

/** Win95/VGA-style raised or sunken 1px bevel. */
function bevelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  light: string,
  dark: string,
  sunken = false
): void {
  ctx.fillStyle = sunken ? dark : light;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillStyle = sunken ? light : dark;
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x + w - 1, y, 1, h);
}

let cachedFloorCanvas: HTMLCanvasElement | null = null;

/**
 * Pre-renders the static casino floor in a 256-colour VGA / 90s PC adventure
 * game style: dithered velvet carpet with woven pattern, marble promenade with
 * gold inlay, panelled mahogany walls with brass sconces, pools of light
 * (ordered dithering) and detailed potted palms.
 */
export function getStaticFloorCanvas(): HTMLCanvasElement {
  if (cachedFloorCanvas) return cachedFloorCanvas;

  const canvas = document.createElement('canvas');
  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const rnd = mulberry32(1993);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };

  // 1. Woven velvet carpet: 3 tones, 2px diamond lattice, fibre noise.
  for (let row = 0; row < MAP_ROWS; row++) {
    for (let col = 0; col < MAP_COLS; col++) {
      const tx = col * TILE_SIZE;
      const ty = row * TILE_SIZE;
      px(tx, ty, TILE_SIZE, TILE_SIZE, (row + col) % 2 === 0 ? '#3E1020' : '#35101C');
      // lattice: diagonal lines forming diamonds
      for (let i = 0; i < TILE_SIZE; i += 2) {
        px(tx + i, ty + i, 1, 1, '#561A2D');
        px(tx + TILE_SIZE - 2 - i, ty + i, 1, 1, '#561A2D');
      }
      // centre rosette
      px(tx + 7, ty + 6, 2, 4, '#7A5A1C');
      px(tx + 6, ty + 7, 4, 2, '#7A5A1C');
      px(tx + 7, ty + 7, 2, 2, '#C9972C');
      // thread highlights
      px(tx + 7, ty + 5, 2, 1, '#8E2A42');
      px(tx + 7, ty + 10, 2, 1, '#2A0C16');
      // tile seams (very subtle)
      px(tx, ty, TILE_SIZE, 1, 'rgba(0,0,0,0.12)');
      px(tx, ty, 1, TILE_SIZE, 'rgba(0,0,0,0.12)');
    }
  }
  for (let i = 0; i < 1600; i++) {
    const nx = Math.floor(rnd() * LOGICAL_WIDTH);
    const ny = Math.floor(rnd() * LOGICAL_HEIGHT);
    px(nx, ny, 1, 1, rnd() > 0.5 ? '#4A1527' : '#2B0B15');
  }

  // 2. Marble promenade with checker inlay and gold border.
  const marbleLight = '#D8CDB4';
  const marbleDark = '#B7AA8C';
  const drawMarble = (x: number, y: number, w: number, h: number) => {
    for (let ty = y; ty < y + h; ty += 8) {
      for (let tx = x; tx < x + w; tx += 8) {
        const even = (Math.floor(tx / 8) + Math.floor(ty / 8)) % 2 === 0;
        px(tx, ty, 8, 8, even ? marbleLight : marbleDark);
        px(tx, ty, 8, 1, even ? '#EFE6D0' : '#C9BC9E');
        px(tx, ty, 1, 8, even ? '#EFE6D0' : '#C9BC9E');
        // veins
        if (rnd() > 0.55) px(tx + 2 + Math.floor(rnd() * 4), ty + 2 + Math.floor(rnd() * 4), 2, 1, '#9C8F73');
      }
    }
  };
  const aisleY = 9 * TILE_SIZE;
  const aisleH = 4 * TILE_SIZE;
  px(TILE_SIZE, aisleY - 3, LOGICAL_WIDTH - TILE_SIZE * 2, aisleH + 6, '#2A0A12');
  px(TILE_SIZE, aisleY - 2, LOGICAL_WIDTH - TILE_SIZE * 2, 2, '#E3B341');
  px(TILE_SIZE, aisleY + aisleH, LOGICAL_WIDTH - TILE_SIZE * 2, 2, '#E3B341');
  px(TILE_SIZE, aisleY, LOGICAL_WIDTH - TILE_SIZE * 2, 1, '#7C5313');
  px(TILE_SIZE, aisleY + aisleH - 1, LOGICAL_WIDTH - TILE_SIZE * 2, 1, '#7C5313');
  // red runner on the aisle
  px(TILE_SIZE + 2, aisleY + 6, LOGICAL_WIDTH - TILE_SIZE * 2 - 4, aisleH - 12, '#6B1228');
  px(TILE_SIZE + 2, aisleY + 6, LOGICAL_WIDTH - TILE_SIZE * 2 - 4, 1, '#A8283F');
  px(TILE_SIZE + 2, aisleY + aisleH - 7, LOGICAL_WIDTH - TILE_SIZE * 2 - 4, 1, '#3A0A16');
  for (let x = TILE_SIZE + 6; x < LOGICAL_WIDTH - TILE_SIZE - 8; x += 12) {
    px(x, aisleY + aisleH / 2 - 1, 6, 2, '#C9972C');
    px(x + 2, aisleY + aisleH / 2 - 3, 2, 6, '#C9972C');
  }
  // marble edges beside the runner
  drawMarble(TILE_SIZE + 2, aisleY + 1, LOGICAL_WIDTH - TILE_SIZE * 2 - 4, 5);
  drawMarble(TILE_SIZE + 2, aisleY + aisleH - 6, LOGICAL_WIDTH - TILE_SIZE * 2 - 4, 5);

  // vertical grand entrance aisle
  const vx = 19 * TILE_SIZE;
  const vw = 5 * TILE_SIZE;
  px(vx - 2, aisleY, vw + 4, 16 * TILE_SIZE, '#2A0A12');
  px(vx, aisleY, 2, 16 * TILE_SIZE, '#E3B341');
  px(vx + vw - 2, aisleY, 2, 16 * TILE_SIZE, '#E3B341');
  px(vx + 2, aisleY, vw - 4, 16 * TILE_SIZE, '#6B1228');
  px(vx + 2, aisleY, 1, 16 * TILE_SIZE, '#A8283F');
  for (let y = aisleY + 8; y < LOGICAL_HEIGHT - TILE_SIZE; y += 16) {
    px(vx + vw / 2 - 1, y, 2, 6, '#C9972C');
    px(vx + vw / 2 - 3, y + 2, 6, 2, '#C9972C');
  }

  // Royal crest medallion (octagonal, gold ring + emerald field + crown)
  const cx = Math.round(21.5 * TILE_SIZE);
  const cy = 11 * TILE_SIZE;
  px(cx - 20, cy - 16, 40, 32, '#7C5313');
  px(cx - 16, cy - 20, 32, 40, '#7C5313');
  px(cx - 19, cy - 15, 38, 30, '#E3B341');
  px(cx - 15, cy - 19, 30, 38, '#E3B341');
  px(cx - 17, cy - 13, 34, 26, '#0D4A2E');
  px(cx - 13, cy - 17, 26, 34, '#0D4A2E');
  px(cx - 15, cy - 11, 30, 22, '#116B42');
  px(cx - 11, cy - 15, 22, 30, '#116B42');
  // crown
  px(cx - 9, cy + 2, 18, 5, '#FACC15');
  px(cx - 9, cy + 2, 18, 1, '#FEF08A');
  px(cx - 9, cy + 6, 18, 1, '#A16207');
  px(cx - 9, cy - 6, 3, 8, '#FACC15');
  px(cx - 2, cy - 9, 4, 11, '#FACC15');
  px(cx + 6, cy - 6, 3, 8, '#FACC15');
  px(cx - 9, cy - 7, 3, 2, '#DC2626');
  px(cx - 2, cy - 10, 4, 2, '#DC2626');
  px(cx + 6, cy - 7, 3, 2, '#DC2626');
  px(cx - 1, cy + 3, 2, 2, '#38BDF8');

  // 3. Panelled mahogany walls.
  const wallH = TILE_SIZE * 2;
  px(0, 0, LOGICAL_WIDTH, wallH, '#26100C');
  for (let x = 0; x < LOGICAL_WIDTH; x += 24) {
    // wood panel with bevel and grain
    px(x + 1, 3, 22, wallH - 9, '#4F2217');
    bevelRect(ctx, x + 1, 3, 22, wallH - 9, '#7A3B28', '#2A110B');
    for (let g = 0; g < 4; g++) {
      px(x + 3 + Math.floor(rnd() * 16), 6 + Math.floor(rnd() * 14), 3 + Math.floor(rnd() * 4), 1, '#5E2A1C');
    }
  }
  // crown moulding + gold trim
  px(0, 0, LOGICAL_WIDTH, 3, '#3A170F');
  px(0, 2, LOGICAL_WIDTH, 1, '#8A5A1A');
  px(0, wallH - 6, LOGICAL_WIDTH, 2, '#2A110B');
  px(0, wallH - 4, LOGICAL_WIDTH, 3, '#E3B341');
  px(0, wallH - 4, LOGICAL_WIDTH, 1, '#FEF08A');
  px(0, wallH - 1, LOGICAL_WIDTH, 1, '#7C5313');
  // brass wall sconces with warm light cones (dithered)
  for (let col = 2; col < MAP_COLS - 2; col += 5) {
    const sx = col * TILE_SIZE + 4;
    px(sx, 6, 8, 12, '#7C5313');
    bevelRect(ctx, sx, 6, 8, 12, '#E3B341', '#4A2E08');
    px(sx + 2, 8, 4, 6, '#FEF08A');
    px(sx + 3, 9, 2, 3, '#FFFFFF');
    px(sx + 1, 16, 6, 2, '#4A2E08');
    for (let yy = 0; yy < 18; yy++) {
      for (let xx = -10; xx < 18; xx++) {
        const dist = Math.hypot(xx - 4, yy * 1.4);
        const t = Math.max(0, 1 - dist / 20);
        if (t > 0 && BAYER_4[(yy + 32) & 3][(xx + sx) & 3] / 16 < t * 0.55) {
          const gx = sx + xx;
          const gy = wallH + yy;
          if (gy < LOGICAL_HEIGHT && gx > TILE_SIZE && gx < LOGICAL_WIDTH - TILE_SIZE) px(gx, gy, 1, 1, 'rgba(250,204,21,0.16)');
        }
      }
    }
  }
  // side + bottom walls
  px(0, 0, TILE_SIZE, LOGICAL_HEIGHT, '#26100C');
  px(LOGICAL_WIDTH - TILE_SIZE, 0, TILE_SIZE, LOGICAL_HEIGHT, '#26100C');
  px(0, LOGICAL_HEIGHT - TILE_SIZE, LOGICAL_WIDTH, TILE_SIZE, '#26100C');
  for (let y = wallH; y < LOGICAL_HEIGHT; y += 16) {
    bevelRect(ctx, 1, y + 1, TILE_SIZE - 3, 14, '#6B311F', '#2A110B');
    bevelRect(ctx, LOGICAL_WIDTH - TILE_SIZE + 2, y + 1, TILE_SIZE - 3, 14, '#6B311F', '#2A110B');
    px(4, y + 6, 6, 1, '#4F2217');
    px(LOGICAL_WIDTH - TILE_SIZE + 5, y + 6, 6, 1, '#4F2217');
  }
  px(TILE_SIZE - 3, wallH - 4, 3, LOGICAL_HEIGHT - TILE_SIZE * 3 + 4, '#E3B341');
  px(LOGICAL_WIDTH - TILE_SIZE, wallH - 4, 3, LOGICAL_HEIGHT - TILE_SIZE * 3 + 4, '#E3B341');
  px(TILE_SIZE - 3, LOGICAL_HEIGHT - TILE_SIZE, LOGICAL_WIDTH - TILE_SIZE * 2 + 6, 3, '#E3B341');
  for (let x = TILE_SIZE; x < LOGICAL_WIDTH - TILE_SIZE; x += 16) {
    px(x + 2, LOGICAL_HEIGHT - TILE_SIZE + 5, 12, 6, '#4F2217');
    bevelRect(ctx, x + 2, LOGICAL_HEIGHT - TILE_SIZE + 5, 12, 6, '#7A3B28', '#2A110B');
  }

  // Grand entrance doorway with striped awning
  const ex = 19 * TILE_SIZE;
  px(ex, LOGICAL_HEIGHT - TILE_SIZE, 5 * TILE_SIZE, TILE_SIZE, '#1A0A08');
  for (let i = 0; i < 10; i++) {
    px(ex + i * 8, LOGICAL_HEIGHT - TILE_SIZE, 8, 5, i % 2 === 0 ? '#B91C1C' : '#FDE68A');
  }
  px(ex, LOGICAL_HEIGHT - TILE_SIZE + 5, 5 * TILE_SIZE, 1, '#450A0A');
  px(ex - 3, LOGICAL_HEIGHT - TILE_SIZE, 3, TILE_SIZE, '#E3B341');
  px(ex + 5 * TILE_SIZE, LOGICAL_HEIGHT - TILE_SIZE, 3, TILE_SIZE, '#E3B341');
  px(ex + 4, LOGICAL_HEIGHT - 8, 5 * TILE_SIZE - 8, 6, '#0C0306');

  // 4. Ambient vignette: ordered-dither darkness towards the walls (very 90s).
  for (let y = 0; y < LOGICAL_HEIGHT; y++) {
    for (let x = 0; x < LOGICAL_WIDTH; x++) {
      const dx = Math.abs(x - LOGICAL_WIDTH / 2) / (LOGICAL_WIDTH / 2);
      const dy = Math.abs(y - LOGICAL_HEIGHT / 2) / (LOGICAL_HEIGHT / 2);
      const v = Math.max(0, (dx * dx + dy * dy) / 2 - 0.28);
      if (BAYER_4[y & 3][x & 3] / 16 < v * 0.9) px(x, y, 1, 1, 'rgba(8,2,6,0.35)');
    }
  }

  // 5. Detailed potted palms (layered fronds, trunk rings, glazed pot).
  for (const palm of DECORATIVE_PALMS) {
    const bx = palm.tileX * TILE_SIZE;
    const by = palm.tileY * TILE_SIZE;
    // dithered contact shadow
    for (let yy = 0; yy < 8; yy++) {
      for (let xx = 0; xx < 26; xx++) {
        if ((xx + yy) % 2 === 0) px(bx + 3 + xx, by + 25 + yy, 1, 1, 'rgba(0,0,0,0.45)');
      }
    }
    px(bx + 14, by + 12, 4, 6, '#5B3A1E');
    px(bx + 14, by + 14, 4, 1, '#3B2410');
    // fronds
    const frond = (ox: number, oy: number, w: number, h: number) => {
      px(bx + ox, by + oy, w, h, '#0F5132');
      px(bx + ox, by + oy, w, 1, '#22C55E');
      px(bx + ox + 1, by + oy + 1, Math.max(1, w - 2), 1, '#15803D');
      px(bx + ox, by + oy + h - 1, w, 1, '#052E1B');
    };
    frond(3, 8, 11, 3);
    frond(18, 8, 11, 3);
    frond(6, 4, 8, 3);
    frond(18, 4, 8, 3);
    frond(11, 1, 10, 4);
    frond(1, 11, 7, 2);
    frond(24, 11, 7, 2);
    // pot
    px(bx + 8, by + 17, 16, 11, '#9A3412');
    px(bx + 7, by + 16, 18, 3, '#EA580C');
    px(bx + 7, by + 16, 18, 1, '#FDBA74');
    px(bx + 9, by + 19, 2, 8, '#C2410C');
    px(bx + 21, by + 19, 2, 8, '#7C2D12');
    px(bx + 11, by + 22, 10, 1, '#FACC15');
    px(bx + 8, by + 27, 16, 1, '#431407');
  }

  cachedFloorCanvas = canvas;
  return canvas;
}

/**
 * Draws a single casino station (pixel furniture + animated accents + crisp pixel signage).
 */
export function drawCasinoStation(
  ctx: CanvasRenderingContext2D,
  st: StationDefinition,
  timeMs: number,
  isHighlighted: boolean,
  occupantCount: number
): void {
  const x = st.tileX * TILE_SIZE;
  const y = st.tileY * TILE_SIZE;
  const w = st.tileW * TILE_SIZE;
  const h = st.tileH * TILE_SIZE;
  const blink = Math.floor(timeMs / 350) % 2 === 0;

  // Floor shadow & felt halo
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  for (let sy = 0; sy < h; sy++) {
    for (let sx = 0; sx < w; sx++) {
      if (sx + 3 >= 0 && ((sx + sy) & 1) === 0) ctx.fillRect(x + 3 + sx, y + 4 + sy, 1, 1);
    }
  }

  // Highlight glow when a player is nearby
  if (isHighlighted) {
    ctx.strokeStyle = blink ? '#FEF08A' : '#EAB308';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
  }

  // Station-specific 90s VGA pixel art furniture (see stationArt.ts)
  drawStationArt(ctx, st.id, x, y, w, h, timeMs);

  // Win95-style overhead station nameplate
  const labelText = st.shortName.toUpperCase();
  ctx.font = 'bold 8px "Silkscreen", monospace';
  const textW = Math.ceil(ctx.measureText(labelText).width);
  const tagW = textW + 10;
  const tagX = Math.round(x + w / 2 - tagW / 2);
  const tagY = y - 10;

  ctx.fillStyle = '#14070B';
  ctx.fillRect(tagX, tagY, tagW, 11);
  ctx.fillStyle = isHighlighted ? '#FEF08A' : st.accentColor;
  ctx.fillRect(tagX, tagY, tagW, 1);
  ctx.fillRect(tagX, tagY, 1, 11);
  ctx.fillStyle = '#000000';
  ctx.fillRect(tagX, tagY + 10, tagW, 1);
  ctx.fillRect(tagX + tagW - 1, tagY, 1, 11);

  ctx.fillStyle = isHighlighted ? '#FEF08A' : '#FAF3E0';
  ctx.textBaseline = 'top';
  ctx.fillText(labelText, tagX + 5, tagY + 1);

  // Small occupancy pip counter if players are inside the table
  if (occupantCount > 0) {
    const occText = `${occupantCount}`;
    ctx.fillStyle = '#10B981';
    ctx.fillRect(tagX + tagW + 2, tagY, 11, 11);
    ctx.fillStyle = '#022C22';
    ctx.fillText(occText, tagX + tagW + 5, tagY + 1);
  }
}
