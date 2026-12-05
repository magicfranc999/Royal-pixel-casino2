import { useMemo } from 'react';

/**
 * Renders an ASCII bitmap as crisp SVG rects (no anti-aliasing, scales by integer-ish sizes).
 * `.` = transparent; any other char is looked up in the palette.
 */
interface PixelSpriteProps {
  rows: string[];
  palette: Record<string, string>;
  className?: string;
  title?: string;
}

export function PixelSprite({ rows, palette, className = 'w-10 h-10', title }: PixelSpriteProps) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const rects = useMemo(() => {
    const out: Array<{ x: number; y: number; w: number; c: string }> = [];
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        if (ch === '.' || !palette[ch]) {
          x++;
          continue;
        }
        let run = 1;
        while (x + run < row.length && row[x + run] === ch) run++;
        out.push({ x, y, w: run, c: palette[ch] });
        x += run;
      }
    });
    return out;
  }, [rows, palette]);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className={`${className} pixelated shrink-0`}
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={r.c} />
      ))}
    </svg>
  );
}

/* ---------------- Slot machine symbols (16x16) ---------------- */

const K = '#14070B';

export const SLOT_SPRITES: Record<string, { rows: string[]; palette: Record<string, string> }> = {
  CHERRY: {
    palette: { k: K, r: '#DC2626', R: '#F87171', d: '#7F1D1D', g: '#16A34A', G: '#4ADE80', b: '#78350F' },
    rows: [
      '................',
      '..........kkk...',
      '.......kkkGggk..',
      '......kbkGggk...',
      '.....kb.kgk.....',
      '....kb..kbk.....',
      '...kb...kb......',
      '..kkkk.kkkk.....',
      '.kRRrrkkRRrrk...',
      '.kRrrrrkRrrrrk..',
      '.krrrrdkrrrrdk..',
      '.krrrddkrrrddk..',
      '..kdddk.kdddk...',
      '...kkk...kkk....',
      '................',
      '................',
    ],
  },
  SEVEN: {
    palette: { k: K, r: '#DC2626', R: '#FCA5A5', d: '#7F1D1D', y: '#FACC15' },
    rows: [
      '................',
      '..kkkkkkkkkkkk..',
      '.kRRRRRRRRRRRrk.',
      '.kRrrrrrrrrrrrk.',
      '.kddddddddrrrdk.',
      '..kkkkkkkrrrdk..',
      '........krrrdk..',
      '.......krrrdk...',
      '......krrrdk....',
      '......krrrdk....',
      '.....krrrdk.....',
      '.....krrrdk.....',
      '.....kddddk.....',
      '......kkkk......',
      '................',
      '................',
    ],
  },
  BAR: {
    palette: { k: K, w: '#F9FAFB', y: '#FACC15', Y: '#FEF08A', d: '#92400E', b: '#1F2937' },
    rows: [
      '................',
      '................',
      '..kkkkkkkkkkkk..',
      '.kYYYYYYYYYYYYk.',
      '.kybbbbbbbbbbyk.',
      '.kybwbbwwbbwbyk.',
      '.kybwwbwbwbwbyk.',
      '.kybwbbwwbbwbyk.',
      '.kybwbbwbwbwbyk.',
      '.kybwwbwbwbwwyk.',
      '.kybbbbbbbbbbyk.',
      '.kddddddddddddk.',
      '..kkkkkkkkkkkk..',
      '................',
      '................',
      '................',
    ],
  },
  BELL: {
    palette: { k: K, y: '#FACC15', Y: '#FEF08A', o: '#CA8A04', d: '#92400E', b: '#B45309' },
    rows: [
      '................',
      '.......kk.......',
      '......kYYk......',
      '.....kYyyok.....',
      '....kYyyyyok....',
      '....kYyyyyok....',
      '...kYyyyyyyok...',
      '...kYyyyyyyok...',
      '..kYyyyyyyyyok..',
      '..kYyyyyyyyyok..',
      '.kYyyyyyyyyyyok.',
      '.kooooooooooood.',
      '..kkkkkkkkkkkk..',
      '.....kkbbkk.....',
      '......kbbk......',
      '.......kk.......',
    ],
  },
  DIAMOND: {
    palette: { k: K, c: '#22D3EE', C: '#CFFAFE', m: '#06B6D4', d: '#0E7490', n: '#164E63' },
    rows: [
      '................',
      '................',
      '...kkkkkkkkkk...',
      '..kCCmcccmcddk..',
      '.kCCCmcccmcdddk.',
      '.kkkkkkkkkkkkkk.',
      '.kCCCmcccmccddk.',
      '..kCCmcccmcddk..',
      '...kCmcccmcdk...',
      '....kCmcmcdk....',
      '.....kCmcdk.....',
      '......kcdk......',
      '.......kk.......',
      '................',
      '................',
      '................',
    ],
  },
};

/* ---------------- Poker chip (12x12) ---------------- */

export function PixelChip({ color = '#DC2626', label, className = 'w-7 h-7' }: { color?: string; label?: string; className?: string }) {
  const rows = [
    '....kkkkkk....',
    '..kkWccccWkk..',
    '.kWWccccccWWk.',
    '.kWcccIIcccWk.',
    'kWcccIIIIcccWk',
    'kcccIIIIIIcccK',
    'kcccIIIIIIcccK',
    'kWcccIIIIcccdk',
    '.kWcccIIcccdk.',
    '.kddcccccddkk.',
    '..kkddccddkk..',
    '....kkkkkk....',
  ];
  const palette = { k: '#14070B', K: '#14070B', W: '#FFFFFF', c: color, d: 'rgba(0,0,0,0.35)', I: 'rgba(255,255,255,0.85)' };
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <PixelSprite rows={rows} palette={palette} className="w-full h-full" />
      {label && (
        <span className="absolute inset-0 flex items-center justify-center font-pixel text-[7px] leading-none text-[#14070B]">{label}</span>
      )}
    </span>
  );
}
