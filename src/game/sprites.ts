import { AVATAR_PALETTES, AvatarPalette, Direction } from '../types/casino';

export const SPRITE_W = 16;
export const SPRITE_H = 22;

const spriteCache = new Map<string, HTMLCanvasElement>();

// ---------------------------------------------------------------------------
// 90s PC "VGA polish" pass: rim light + under-shade + ordered dither + outline
// ---------------------------------------------------------------------------
type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

interface PolishOptions {
  /** Color (hex) that receives a checkerboard dither toward `ditherTo` in its lower half. */
  ditherFrom?: string;
  ditherTo?: string;
  ditherMinY?: number;
  outline?: string;
}

/**
 * Turns a flat sprite into a detailed 90s-PC-style sprite while keeping the
 * hard pixel grid: 1px selective outline, top-left rim light, bottom-right
 * shade and a checkerboard dither on the main clothing color.
 */
function polishSprite(canvas: HTMLCanvasElement, opts: PolishOptions = {}): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;
  const src = ctx.getImageData(0, 0, w, h);
  const out = ctx.createImageData(w, h);
  const d = src.data;
  const o = out.data;
  const alphaAt = (x: number, y: number) =>
    x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3];

  const outlineRgb = hexToRgb(opts.outline ?? '#0B0510');
  const dFrom = opts.ditherFrom ? hexToRgb(opts.ditherFrom) : null;
  const dTo = opts.ditherTo ? hexToRgb(opts.ditherTo) : null;
  const dMinY = opts.ditherMinY ?? 13;
  const white: RGB = [255, 244, 214];
  const black: RGB = [12, 5, 16];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] > 0) {
        let c: RGB = [d[i], d[i + 1], d[i + 2]];
        const isInk = c[0] < 40 && c[1] < 30 && c[2] < 40;

        if (dFrom && dTo && y >= dMinY && (x + y) % 2 === 0) {
          if (c[0] === dFrom[0] && c[1] === dFrom[1] && c[2] === dFrom[2]) c = dTo;
        }
        if (!isInk) {
          if (alphaAt(x, y - 1) === 0 || alphaAt(x - 1, y) === 0) c = mixRgb(c, white, 0.28);
          else if (alphaAt(x, y + 1) === 0 || alphaAt(x + 1, y) === 0) c = mixRgb(c, black, 0.32);
        }
        o[i] = c[0];
        o[i + 1] = c[1];
        o[i + 2] = c[2];
        o[i + 3] = 255;
      } else {
        const touches =
          alphaAt(x - 1, y) > 0 || alphaAt(x + 1, y) > 0 || alphaAt(x, y - 1) > 0 || alphaAt(x, y + 1) > 0;
        if (touches) {
          o[i] = outlineRgb[0];
          o[i + 1] = outlineRgb[1];
          o[i + 2] = outlineRgb[2];
          o[i + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(out, 0, 0);
}


export function getAvatarPalette(colorId: string): AvatarPalette {
  return AVATAR_PALETTES.find((p) => p.id === colorId) ?? AVATAR_PALETTES[0];
}

/**
 * Generates and caches a 16x22 16-bit pixel art character sprite
 * for a given palette, direction, and walk frame (0 = idle, 1 = step L, 2 = step R).
 */
export function getCharacterSpriteCanvas(
  colorId: string,
  dir: Direction,
  frame: number
): HTMLCanvasElement {
  const safeFrame = frame % 3;
  const key = `${colorId}:${dir}:${safeFrame}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const palette = getAvatarPalette(colorId);
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  const outline = '#12080C';
  const pants = '#1E1B24';
  const shoe = '#09090B';

  // Head bob on walking frames
  const bob = safeFrame === 0 ? 0 : -1;

  if (dir === 'down') {
    // Hair & head outline
    px(4, 1 + bob, 8, 2, outline);
    px(3, 2 + bob, 10, 6, outline);
    px(4, 2 + bob, 8, 3, palette.hair);
    px(5, 2 + bob, 6, 1, palette.hatOrTie); // Subtle crown/band accent
    // Face
    px(4, 5 + bob, 8, 4, palette.skin);
    px(5, 6 + bob, 2, 2, '#1A1110'); // Left eye
    px(9, 6 + bob, 2, 2, '#1A1110'); // Right eye
    px(5, 6 + bob, 1, 1, '#FFFFFF'); // Eye glint
    px(9, 6 + bob, 1, 1, '#FFFFFF');

    // Torso (Tuxedo / Vest)
    px(3, 9 + bob, 10, 7, outline);
    px(4, 10 + bob, 8, 6, palette.suit);
    px(4, 14 + bob, 8, 2, palette.suitShadow);
    // Shirt & bow tie
    px(6, 10 + bob, 4, 4, palette.shirt);
    px(7, 10 + bob, 2, 2, palette.hatOrTie);

    // Arms with swing
    const lArmY = safeFrame === 1 ? 11 : safeFrame === 2 ? 9 : 10;
    const rArmY = safeFrame === 2 ? 11 : safeFrame === 1 ? 9 : 10;
    px(2, lArmY + bob, 2, 4, palette.suitShadow);
    px(2, lArmY + 4 + bob, 2, 1, palette.skin);
    px(12, rArmY + bob, 2, 4, palette.suitShadow);
    px(12, rArmY + 4 + bob, 2, 1, palette.skin);

    // Legs
    const lLegH = safeFrame === 1 ? 3 : 4;
    const rLegH = safeFrame === 2 ? 3 : 4;
    px(4, 16, 3, lLegH, pants);
    px(4, 16 + lLegH, 3, 2, shoe);
    px(9, 16, 3, rLegH, pants);
    px(9, 16 + rLegH, 3, 2, shoe);
  } else if (dir === 'up') {
    px(4, 1 + bob, 8, 2, outline);
    px(3, 2 + bob, 10, 7, outline);
    px(4, 2 + bob, 8, 6, palette.hair);
    px(5, 3 + bob, 6, 1, palette.hatOrTie);
    px(5, 8 + bob, 6, 1, palette.skin); // Neck

    // Back of suit
    px(3, 9 + bob, 10, 7, outline);
    px(4, 10 + bob, 8, 6, palette.suit);
    px(4, 14 + bob, 8, 2, palette.suitShadow);

    const lArmY = safeFrame === 1 ? 11 : safeFrame === 2 ? 9 : 10;
    const rArmY = safeFrame === 2 ? 11 : safeFrame === 1 ? 9 : 10;
    px(2, lArmY + bob, 2, 4, palette.suitShadow);
    px(12, rArmY + bob, 2, 4, palette.suitShadow);

    const lLegH = safeFrame === 1 ? 3 : 4;
    const rLegH = safeFrame === 2 ? 3 : 4;
    px(4, 16, 3, lLegH, pants);
    px(4, 16 + lLegH, 3, 2, shoe);
    px(9, 16, 3, rLegH, pants);
    px(9, 16 + rLegH, 3, 2, shoe);
  } else {
    // Left / Right side profile
    const isRight = dir === 'right';
    const flipX = (x: number, w: number) => (isRight ? SPRITE_W - x - w : x);

    // Head
    px(flipX(4, 8), 1 + bob, 8, 8, outline);
    px(flipX(4, 7), 2 + bob, 7, 3, palette.hair);
    px(flipX(6, 5), 2 + bob, 5, 1, palette.hatOrTie);
    px(flipX(4, 6), 5 + bob, 6, 4, palette.skin);
    px(flipX(7, 3), 5 + bob, 3, 3, palette.hair); // Back hair
    px(flipX(5, 1), 6 + bob, 1, 2, '#1A1110'); // Eye

    // Body
    px(flipX(4, 8), 9 + bob, 8, 7, outline);
    px(flipX(5, 6), 10 + bob, 6, 6, palette.suit);
    px(flipX(4, 2), 10 + bob, 2, 3, palette.shirt);
    px(flipX(4, 1), 11 + bob, 1, 2, palette.hatOrTie);

    // Legs stride
    if (safeFrame === 0) {
      px(flipX(5, 5), 16, 5, 4, pants);
      px(flipX(4, 6), 20, 6, 2, shoe);
    } else if (safeFrame === 1) {
      px(flipX(3, 4), 16, 4, 4, pants);
      px(flipX(2, 5), 20, 5, 2, shoe);
      px(flipX(8, 4), 16, 4, 3, pants);
      px(flipX(8, 4), 19, 4, 2, shoe);
    } else {
      px(flipX(8, 4), 16, 4, 4, pants);
      px(flipX(8, 5), 20, 5, 2, shoe);
      px(flipX(4, 4), 16, 4, 3, pants);
      px(flipX(3, 4), 19, 4, 2, shoe);
    }

    // Arm swing
    const armOffset = safeFrame === 1 ? -1 : safeFrame === 2 ? 2 : 0;
    px(flipX(6 + armOffset, 3), 10 + bob, 3, 5, palette.suitShadow);
    px(flipX(6 + armOffset, 2), 15 + bob, 2, 1, palette.skin);
  }

  polishSprite(canvas, { ditherFrom: palette.suit, ditherTo: palette.suitShadow, ditherMinY: 13 });

  spriteCache.set(key, canvas);
  return canvas;
}

/**
 * Generates and caches a 16-bit Casino Security Guard sprite
 * (blue uniform, peaked security cap with gold badge, sunglasses)
 * inspired by the security officer in Super Caesars Palace.
 */
export function getGuardSpriteCanvas(dir: Direction, frame: number): HTMLCanvasElement {
  const safeFrame = frame % 3;
  const key = `security-guard:${dir}:${safeFrame}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_W;
  canvas.height = SPRITE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  const outline = '#090D16';
  const capBlue = '#1D4ED8';
  const capDark = '#1E3A8A';
  const uniformBlue = '#2563EB';
  const uniformShadow = '#1E40AF';
  const pants = '#0F172A';
  const gold = '#FACC15';
  const skin = '#F5C49E';
  const shoe = '#09090B';
  const bob = safeFrame === 0 ? 0 : -1;

  if (dir === 'down') {
    // Peaked cap
    px(3, 0 + bob, 10, 4, outline);
    px(4, 1 + bob, 8, 2, capBlue);
    px(7, 1 + bob, 2, 2, gold); // Gold cap badge
    px(3, 3 + bob, 10, 2, capDark); // Visor brim
    // Face + dark sunglasses
    px(4, 5 + bob, 8, 4, skin);
    px(4, 5 + bob, 8, 2, '#09090B'); // Sunglasses
    px(5, 5 + bob, 2, 1, '#60A5FA'); // Glint
    px(9, 5 + bob, 2, 1, '#60A5FA');
    // Blue uniform torso + gold buttons & belt
    px(2, 9 + bob, 12, 7, outline);
    px(3, 10 + bob, 10, 5, uniformBlue);
    px(3, 14 + bob, 10, 2, pants);
    px(7, 10 + bob, 2, 3, gold); // Badge & buttons
    px(7, 14 + bob, 2, 2, gold); // Belt buckle
    // Arms
    const lArmY = safeFrame === 1 ? 11 : safeFrame === 2 ? 9 : 10;
    const rArmY = safeFrame === 2 ? 11 : safeFrame === 1 ? 9 : 10;
    px(1, lArmY + bob, 2, 4, uniformShadow);
    px(1, lArmY + 4 + bob, 2, 1, skin);
    px(13, rArmY + bob, 2, 4, uniformShadow);
    px(13, rArmY + 4 + bob, 2, 1, skin);
    // Legs
    const lLegH = safeFrame === 1 ? 3 : 4;
    const rLegH = safeFrame === 2 ? 3 : 4;
    px(4, 16, 3, lLegH, pants);
    px(4, 16 + lLegH, 3, 2, shoe);
    px(9, 16, 3, rLegH, pants);
    px(9, 16 + rLegH, 3, 2, shoe);
  } else if (dir === 'up') {
    px(3, 0 + bob, 10, 5, outline);
    px(4, 1 + bob, 8, 3, capBlue);
    px(4, 4 + bob, 8, 3, capDark);
    px(5, 7 + bob, 6, 2, skin);
    px(2, 9 + bob, 12, 7, outline);
    px(3, 10 + bob, 10, 5, uniformBlue);
    px(3, 14 + bob, 10, 2, pants);
    const lArmY = safeFrame === 1 ? 11 : safeFrame === 2 ? 9 : 10;
    const rArmY = safeFrame === 2 ? 11 : safeFrame === 1 ? 9 : 10;
    px(1, lArmY + bob, 2, 4, uniformShadow);
    px(13, rArmY + bob, 2, 4, uniformShadow);
    const lLegH = safeFrame === 1 ? 3 : 4;
    const rLegH = safeFrame === 2 ? 3 : 4;
    px(4, 16, 3, lLegH, pants);
    px(4, 16 + lLegH, 3, 2, shoe);
    px(9, 16, 3, rLegH, pants);
    px(9, 16 + rLegH, 3, 2, shoe);
  } else {
    const isRight = dir === 'right';
    const flipX = (x: number, w: number) => (isRight ? SPRITE_W - x - w : x);
    px(flipX(3, 10), 0 + bob, 10, 5, outline);
    px(flipX(4, 8), 1 + bob, 8, 2, capBlue);
    px(flipX(2, 9), 3 + bob, 9, 2, capDark); // Visor sticking forward
    px(flipX(4, 7), 5 + bob, 7, 4, skin);
    px(flipX(4, 4), 5 + bob, 4, 2, '#09090B'); // Sunglasses
    px(flipX(3, 9), 9 + bob, 9, 7, outline);
    px(flipX(4, 7), 10 + bob, 7, 5, uniformBlue);
    px(flipX(4, 7), 14 + bob, 7, 2, pants);
    px(flipX(4, 2), 14 + bob, 2, 2, gold);
    if (safeFrame === 0) {
      px(flipX(5, 5), 16, 5, 4, pants);
      px(flipX(4, 6), 20, 6, 2, shoe);
    } else if (safeFrame === 1) {
      px(flipX(3, 4), 16, 4, 4, pants);
      px(flipX(2, 5), 20, 5, 2, shoe);
      px(flipX(8, 4), 16, 4, 3, pants);
      px(flipX(8, 4), 19, 4, 2, shoe);
    } else {
      px(flipX(8, 4), 16, 4, 4, pants);
      px(flipX(8, 5), 20, 5, 2, shoe);
      px(flipX(4, 4), 16, 4, 3, pants);
      px(flipX(3, 4), 19, 4, 2, shoe);
    }
    const armOffset = safeFrame === 1 ? -1 : safeFrame === 2 ? 2 : 0;
    px(flipX(6 + armOffset, 3), 10 + bob, 3, 5, uniformShadow);
    px(flipX(6 + armOffset, 2), 15 + bob, 2, 1, skin);
  }

  polishSprite(canvas, { ditherFrom: uniformBlue, ditherTo: uniformShadow, ditherMinY: 12 });

  spriteCache.set(key, canvas);
  return canvas;
}
