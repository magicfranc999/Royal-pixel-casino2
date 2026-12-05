/**
 * Arte vectorial de cartas: baraja inglesa (póker/francesa) y baraja española (Fournier).
 *
 * Todo se genera como strings SVG sin dependencias para poder renderizarse
 * como <img src="data:image/svg+xml..."> (ids locales, sin colisiones entre cartas).
 */
import type { PlayingCard, SpanishCard, SpanishSuit, Suit } from '../../types/minigames';

const INK = '#2a1a10';
const SKIN = '#f2c9a3';
const SKIN_SHADE = '#d9a77c';
const FONT = "Georgia, 'Times New Roman', 'DejaVu Serif', serif";

const cache = new Map<string, string>();

export function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function memo(key: string, build: () => string): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const uri = svgToDataUri(build());
  cache.set(key, uri);
  return uri;
}

function place(x: number, y: number, scale = 1, rot = 0, inner = ''): string {
  const r = rot ? ` rotate(${rot})` : '';
  return `<g transform="translate(${x} ${y}) scale(${scale})${r}">${inner}</g>`;
}

/* ======================================================================
 *  BARAJA INGLESA
 * ==================================================================== */

const RED = '#c8201e';
const BLACK = '#1a1a22';

function suitColor(suit: Suit): string {
  return suit === 'hearts' || suit === 'diamonds' ? RED : BLACK;
}

/** Palo centrado en (0,0), ~24 unidades de alto. */
function suitShape(suit: Suit, color: string): string {
  switch (suit) {
    case 'hearts':
      return `<path fill="${color}" d="M0 11 C-4 7 -12.5 2 -12.5 -4.5 C-12.5 -9.5 -9 -12 -5.5 -12 C-2.8 -12 -0.9 -10.4 0 -7.8 C0.9 -10.4 2.8 -12 5.5 -12 C9 -12 12.5 -9.5 12.5 -4.5 C12.5 2 4 7 0 11 Z"/>`;
    case 'diamonds':
      return `<path fill="${color}" d="M0 -12.5 C2.5 -7 6 -3.2 9.5 0 C6 3.2 2.5 7 0 12.5 C-2.5 7 -6 3.2 -9.5 0 C-6 -3.2 -2.5 -7 0 -12.5 Z"/>`;
    case 'spades':
      return `<path fill="${color}" d="M0 -12.5 C2.5 -8 12.5 -3.6 12.5 3 C12.5 7.8 6.6 9.4 3.2 6 C3.6 9.2 4.2 11 6.8 12.5 L-6.8 12.5 C-4.2 11 -3.6 9.2 -3.2 6 C-6.6 9.4 -12.5 7.8 -12.5 3 C-12.5 -3.6 -2.5 -8 0 -12.5 Z"/>`;
    case 'clubs':
      return `<g fill="${color}"><circle cx="0" cy="-6.6" r="5.7"/><circle cx="-6.7" cy="3.3" r="5.7"/><circle cx="6.7" cy="3.3" r="5.7"/><circle cx="0" cy="0.6" r="4.2"/><path d="M-1.5 2 C-1.5 8 -3 11 -6.2 12.6 L6.2 12.6 C3 11 1.5 8 1.5 2 Z"/></g>`;
  }
}

function rankLabel(rank: number): string {
  if (rank === 1) return 'A';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

/** Layouts clásicos de pips: [columna(0 izq,1 centro,2 der), fila 0..1]. */
const PIP_LAYOUT: Record<number, Array<[number, number]>> = {
  2: [[1, 0], [1, 1]],
  3: [[1, 0], [1, 0.5], [1, 1]],
  4: [[0, 0], [2, 0], [0, 1], [2, 1]],
  5: [[0, 0], [2, 0], [1, 0.5], [0, 1], [2, 1]],
  6: [[0, 0], [2, 0], [0, 0.5], [2, 0.5], [0, 1], [2, 1]],
  7: [[0, 0], [2, 0], [1, 0.25], [0, 0.5], [2, 0.5], [0, 1], [2, 1]],
  8: [[0, 0], [2, 0], [1, 0.25], [0, 0.5], [2, 0.5], [1, 0.75], [0, 1], [2, 1]],
  9: [[0, 0], [2, 0], [0, 1 / 3], [2, 1 / 3], [0, 2 / 3], [2, 2 / 3], [0, 1], [2, 1], [1, 0.5]],
  10: [[0, 0], [2, 0], [0, 1 / 3], [2, 1 / 3], [0, 2 / 3], [2, 2 / 3], [0, 1], [2, 1], [1, 1 / 6], [1, 5 / 6]],
};

const PIP_X = [34, 50, 66];
const PIP_TOP = 28;
const PIP_BOTTOM = 112;

/** Figura (busto) de J / Q / K en un cuadro local de 52x46. Se duplica girada 180°. */
function courtFigure(rank: number, suit: Suit): string {
  const gold = '#f2c230';
  const goldDark = '#b88a10';
  const blue = '#1f4e9c';
  const red = '#c8201e';
  const miniSuit = place(8, 8, 0.42, 0, suitShape(suit, suitColor(suit)));

  if (rank === 13) {
    // REY
    return `
      <path d="M2 46 L5 34 Q14 28 26 28 Q38 28 47 34 L50 46 Z" fill="${red}" stroke="${INK}" stroke-width=".7"/>
      <rect x="23.6" y="32" width="4.8" height="14" fill="${gold}" stroke="${goldDark}" stroke-width=".4"/>
      <path d="M4 42 L48 42" stroke="${gold}" stroke-width="1.6"/>
      <path d="M9 33.5 Q26 22 43 33.5 Q26 41 9 33.5 Z" fill="#fff" stroke="${INK}" stroke-width=".6"/>
      <g fill="${INK}"><ellipse cx="17" cy="33" rx=".9" ry="1.6"/><ellipse cx="22" cy="35" rx=".9" ry="1.6"/><ellipse cx="30" cy="35" rx=".9" ry="1.6"/><ellipse cx="35" cy="33" rx=".9" ry="1.6"/></g>
      <ellipse cx="19.2" cy="17" rx="2" ry="3.6" fill="#e6e1d6" stroke="${INK}" stroke-width=".4"/>
      <ellipse cx="32.8" cy="17" rx="2" ry="3.6" fill="#e6e1d6" stroke="${INK}" stroke-width=".4"/>
      <ellipse cx="26" cy="17" rx="7.2" ry="8.4" fill="${SKIN}" stroke="${INK}" stroke-width=".7"/>
      <path d="M19.6 19 Q19.6 31 26 33.5 Q32.4 31 32.4 19 Q29.4 25.5 26 25.5 Q22.6 25.5 19.6 19 Z" fill="#ece7dc" stroke="${INK}" stroke-width=".6"/>
      <path d="M21.4 20.4 Q26 23.8 30.6 20.4 Q26 26 21.4 20.4 Z" fill="#cfc9bd" stroke="${INK}" stroke-width=".4"/>
      <circle cx="23" cy="15.6" r="1" fill="${INK}"/><circle cx="29" cy="15.6" r="1" fill="${INK}"/>
      <path d="M21 13.4 L24.6 13.8 M31 13.4 L27.4 13.8" stroke="${INK}" stroke-width=".7" fill="none"/>
      <path d="M26 16.4 L25.1 19.6 L27 19.6" stroke="${SKIN_SHADE}" stroke-width=".7" fill="none"/>
      <path d="M18.4 10.4 L19 2 L22.8 6.4 L26 0.4 L29.2 6.4 L33 2 L33.6 10.4 Z" fill="${gold}" stroke="${INK}" stroke-width=".7"/>
      <rect x="18.4" y="8.6" width="15.2" height="2.8" fill="${red}" stroke="${INK}" stroke-width=".4"/>
      <circle cx="22.5" cy="10" r=".9" fill="${blue}"/><circle cx="26" cy="10" r=".9" fill="#fff"/><circle cx="29.5" cy="10" r=".9" fill="${blue}"/>
      <rect x="43.2" y="3" width="1.8" height="32" fill="#d7dde6" stroke="${INK}" stroke-width=".45"/>
      <rect x="39.6" y="34.4" width="9" height="1.8" fill="${gold}" stroke="${INK}" stroke-width=".4"/>
      <circle cx="44.1" cy="39.5" r="2.4" fill="${SKIN}" stroke="${INK}" stroke-width=".5"/>
      ${miniSuit}`;
  }

  if (rank === 12) {
    // REINA
    return `
      <path d="M2 46 L6 34 Q14 28 26 28 Q38 28 46 34 L50 46 Z" fill="${blue}" stroke="${INK}" stroke-width=".7"/>
      <path d="M13 34 Q26 46 39 34" stroke="${gold}" stroke-width="2.2" fill="none"/>
      <g fill="${red}" stroke="${INK}" stroke-width=".3"><circle cx="20" cy="38.5" r="1.2"/><circle cx="26" cy="41" r="1.4"/><circle cx="32" cy="38.5" r="1.2"/></g>
      <path d="M15.6 18 Q14.6 5.6 26 4.8 Q37.4 5.6 36.4 18 Q38.6 29 34.4 36 L17.6 36 Q13.4 29 15.6 18 Z" fill="#c98b2b" stroke="${INK}" stroke-width=".6"/>
      <ellipse cx="26" cy="17.4" rx="6.6" ry="7.8" fill="${SKIN}" stroke="${INK}" stroke-width=".7"/>
      <path d="M19.6 14.4 Q26 6.6 32.4 14.4 Q26 10.8 19.6 14.4 Z" fill="#c98b2b"/>
      <circle cx="23.2" cy="16.4" r=".95" fill="${INK}"/><circle cx="28.8" cy="16.4" r=".95" fill="${INK}"/>
      <path d="M21.6 14.4 Q23.2 13.6 24.8 14.2 M27.2 14.2 Q28.8 13.6 30.4 14.4" stroke="${INK}" stroke-width=".6" fill="none"/>
      <path d="M26 17 L25.2 20 L26.9 20" stroke="${SKIN_SHADE}" stroke-width=".6" fill="none"/>
      <path d="M23.4 22.2 Q26 24 28.6 22.2 Q26 22.9 23.4 22.2 Z" fill="${red}" stroke="${red}" stroke-width=".6"/>
      <path d="M19.8 9 L20.2 3.2 L23.2 6 L26 1.6 L28.8 6 L31.8 3.2 L32.2 9 Z" fill="${gold}" stroke="${INK}" stroke-width=".7"/>
      <rect x="19.8" y="7.6" width="12.4" height="2.2" fill="${red}" stroke="${INK}" stroke-width=".4"/>
      <path d="M9 46 L9.6 27" stroke="#2f7a2a" stroke-width="1.2"/>
      <g stroke="${INK}" stroke-width=".4"><circle cx="9.6" cy="23" r="2.2" fill="${gold}"/><circle cx="9.6" cy="19.4" r="2" fill="${red}"/><circle cx="6.6" cy="22" r="2" fill="${red}"/><circle cx="12.6" cy="22" r="2" fill="${red}"/><circle cx="7.6" cy="25.6" r="1.9" fill="${red}"/><circle cx="11.6" cy="25.6" r="1.9" fill="${red}"/><circle cx="9.6" cy="22.6" r="1.4" fill="${gold}"/></g>
      <circle cx="9.6" cy="31.5" r="2.2" fill="${SKIN}" stroke="${INK}" stroke-width=".5"/>
      ${place(43, 12, 0.42, 0, suitShape(suit, suitColor(suit)))}`;
  }

  // SOTA / JOTA
  return `
    <path d="M2 46 L6 35 Q14 29 26 29 Q38 29 46 35 L50 46 Z" fill="${red}" stroke="${INK}" stroke-width=".7"/>
    <path d="M26 29 Q38 29 46 35 L50 46 L26 46 Z" fill="${blue}" stroke="${INK}" stroke-width=".7"/>
    <path d="M26 29 L26 46" stroke="${INK}" stroke-width=".5"/>
    <path d="M17 32.4 Q26 38.4 35 32.4 L35 35 Q26 41 17 35 Z" fill="#fff" stroke="${INK}" stroke-width=".5"/>
    <path d="M16.6 18 Q15.8 5.6 26 5 Q36.2 5.6 35.4 18 L35.6 26 Q33.6 22 31.4 21 L20.6 21 Q18.4 22 16.4 26 Z" fill="#8a4b1f" stroke="${INK}" stroke-width=".6"/>
    <ellipse cx="26" cy="17" rx="6.4" ry="7.6" fill="${SKIN}" stroke="${INK}" stroke-width=".7"/>
    <path d="M19.8 13.4 Q26 9 32.2 13.4 Q26 11.6 19.8 13.4 Z" fill="#8a4b1f"/>
    <circle cx="23.2" cy="16.2" r=".95" fill="${INK}"/><circle cx="28.8" cy="16.2" r=".95" fill="${INK}"/>
    <path d="M26 16.8 L25.2 19.6 L26.9 19.6" stroke="${SKIN_SHADE}" stroke-width=".6" fill="none"/>
    <path d="M23.8 22 Q26 23.4 28.2 22" stroke="${red}" stroke-width=".8" fill="none"/>
    <path d="M14.6 10.6 Q15.4 1.4 27 2.2 Q37.6 3 38 10.6 Q27 6.8 14.6 10.6 Z" fill="${blue}" stroke="${INK}" stroke-width=".7"/>
    <path d="M36 4 Q46 -1 49 9" stroke="${red}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M7 46 L7 6" stroke="#8a5a2b" stroke-width="1.7"/>
    <path d="M7 1 L3.4 8.2 L7 6.6 L10.6 8.2 Z" fill="#d7dde6" stroke="${INK}" stroke-width=".5"/>
    <circle cx="7" cy="33" r="2.3" fill="${SKIN}" stroke="${INK}" stroke-width=".5"/>
    ${place(43, 14, 0.42, 0, suitShape(suit, suitColor(suit)))}`;
}

function cornerIndex(label: string, suit: Suit): string {
  const color = suitColor(suit);
  const fontSize = label.length > 1 ? 17 : 22;
  return `<text x="11" y="21" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${fontSize}" fill="${color}">${label}</text>${place(11, 33, 0.55, 0, suitShape(suit, color))}`;
}

export function englishCardUri(card: PlayingCard): string {
  return memo(`en:${card.suit}:${card.rank}`, () => {
    const color = suitColor(card.suit);
    const label = rankLabel(card.rank);
    let center = '';

    if (card.rank === 1) {
      const big = card.suit === 'spades' ? 3.1 : 2.7;
      center = place(50, 70, big, 0, suitShape(card.suit, color));
    } else if (card.rank >= 11) {
      const fig = courtFigure(card.rank, card.suit);
      center = `
        <rect x="24" y="24" width="52" height="92" fill="#fffdf4" stroke="${INK}" stroke-width=".9"/>
        <g transform="translate(24 24)">${fig}</g>
        <g transform="rotate(180 50 70) translate(24 24)">${fig}</g>
        <path d="M24 70 L76 70" stroke="${INK}" stroke-width=".7"/>`;
    } else {
      const layout = PIP_LAYOUT[card.rank] ?? [];
      center = layout
        .map(([col, row]) => {
          const y = PIP_TOP + row * (PIP_BOTTOM - PIP_TOP);
          const flip = row > 0.5 ? 180 : 0;
          return place(PIP_X[col], y, 0.82, flip, suitShape(card.suit, color));
        })
        .join('');
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">
      <rect x=".7" y=".7" width="98.6" height="138.6" rx="7" fill="#fffef9" stroke="${INK}" stroke-width="1.4"/>
      ${cornerIndex(label, card.suit)}
      <g transform="rotate(180 50 70)">${cornerIndex(label, card.suit)}</g>
      ${center}
    </svg>`;
  });
}

export function englishBackUri(): string {
  return memo('en:back', () => {
    let lattice = '';
    for (let i = -140; i <= 140; i += 9) {
      lattice += `<path d="M${i} 0 L${i + 130} 130 M${i + 130} 0 L${i} 130" stroke="#e9eefb" stroke-width=".7" opacity=".55"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140">
      <defs><clipPath id="bk"><rect x="8" y="8" width="84" height="124" rx="2"/></clipPath></defs>
      <rect x=".7" y=".7" width="98.6" height="138.6" rx="7" fill="#fffef9" stroke="${INK}" stroke-width="1.4"/>
      <rect x="5" y="5" width="90" height="130" rx="3" fill="#1b3a8f" stroke="${INK}" stroke-width=".8"/>
      <g clip-path="url(#bk)" transform="translate(0 5)">${lattice}</g>
      <rect x="8" y="8" width="84" height="124" rx="2" fill="none" stroke="#fff" stroke-width="1.6"/>
      <ellipse cx="50" cy="70" rx="24" ry="32" fill="#1b3a8f" stroke="#fff" stroke-width="1.6"/>
      <ellipse cx="50" cy="70" rx="19" ry="27" fill="none" stroke="#f2c230" stroke-width="1"/>
      ${place(50, 70, 1.5, 0, suitShape('spades', '#fff'))}
      ${place(50, 42, 0.45, 0, suitShape('diamonds', '#f2c230'))}
      ${place(50, 98, 0.45, 180, suitShape('diamonds', '#f2c230'))}
    </svg>`;
  });
}

/* ======================================================================
 *  BARAJA ESPAÑOLA (estilo Fournier)
 * ==================================================================== */

const GOLD = '#e9a915';
const GOLD_LIGHT = '#f6c93f';
const GOLD_DARK = '#7a4b0a';

/** Objeto del palo centrado en (0,0), ~46 unidades de alto. */
function spanishItem(suit: SpanishSuit): string {
  if (suit === 'oro') {
    let petals = '';
    for (let a = 0; a < 8; a++) {
      petals += `<ellipse cx="0" cy="-8.4" rx="2.4" ry="3.7" transform="rotate(${a * 45})" fill="#d98c0e" stroke="${GOLD_DARK}" stroke-width=".5"/>`;
    }
    return `
      <circle r="18.6" fill="${GOLD}" stroke="#4a2a05" stroke-width="1.7"/>
      <circle r="15.6" fill="${GOLD_LIGHT}" stroke="#9a6710" stroke-width=".8"/>
      <circle r="13" fill="none" stroke="#b9801a" stroke-width="1" stroke-dasharray="1.7 1.7"/>
      ${petals}
      <circle r="5" fill="${GOLD}" stroke="#4a2a05" stroke-width=".9"/>
      <circle r="2.2" fill="#fff0b0" stroke="#9a6710" stroke-width=".5"/>
      <path d="M-12.6 -8 A15 15 0 0 1 -3.5 -14.4" stroke="#fff6c8" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
  }

  if (suit === 'copa') {
    return `
      <ellipse cx="0" cy="22" rx="10" ry="2.8" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width=".9"/>
      <path d="M-7 21 Q-2.6 17.6 -2.4 13 L2.4 13 Q2.6 17.6 7 21 Z" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width=".9"/>
      <rect x="-2.2" y="6" width="4.4" height="8" fill="${GOLD_LIGHT}" stroke="${GOLD_DARK}" stroke-width=".8"/>
      <ellipse cx="0" cy="10.4" rx="5.4" ry="3" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width=".9"/>
      <path d="M-15 -16 C-23 -14 -22 -3 -11.6 -3 M15 -16 C23 -14 22 -3 11.6 -3" fill="none" stroke="${GOLD_DARK}" stroke-width="3.6" stroke-linecap="round"/>
      <path d="M-15 -16 C-23 -14 -22 -3 -11.6 -3 M15 -16 C23 -14 22 -3 11.6 -3" fill="none" stroke="${GOLD}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M-15 -16 L15 -16 C15 -1 9 7.6 0 8.6 C-9 7.6 -15 -1 -15 -16 Z" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="1.1"/>
      <path d="M-13 -13 L13 -13 C12.8 -6 10.6 -1 6.6 2.4 L-6.6 2.4 C-10.6 -1 -12.8 -6 -13 -13 Z" fill="#c8281e" stroke="#7d130d" stroke-width=".6"/>
      <ellipse cx="0" cy="-16" rx="15" ry="3" fill="${GOLD_LIGHT}" stroke="${GOLD_DARK}" stroke-width="1"/>
      <ellipse cx="0" cy="-16" rx="12" ry="1.8" fill="#8e1a12"/>
      <path d="M-9 -9 Q-9 -2 -5.4 0" stroke="#ff8a7a" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <path d="M-4 5.6 Q0 8 4 5.6" stroke="${GOLD_DARK}" stroke-width=".7" fill="none"/>`;
  }

  if (suit === 'espada') {
    return `
      <path d="M0 -25 C4.2 -13 4.8 -1 3.2 9 L-3.2 9 C-3.6 -1 -3.8 -13 0 -25 Z" fill="#d3dbe7" stroke="#22304d" stroke-width="1.1"/>
      <path d="M0 -25 C4.2 -13 4.8 -1 3.2 9 L0 9 Z" fill="#a9b7cc"/>
      <path d="M0 -20 L0 8" stroke="#6f84a6" stroke-width=".9"/>
      <path d="M-10.5 9 Q0 5.4 10.5 9 L10.5 12 Q0 8.6 -10.5 12 Z" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width="1"/>
      <circle cx="-10.8" cy="10.6" r="2.1" fill="${GOLD_LIGHT}" stroke="${GOLD_DARK}" stroke-width=".8"/>
      <circle cx="10.8" cy="10.6" r="2.1" fill="${GOLD_LIGHT}" stroke="${GOLD_DARK}" stroke-width=".8"/>
      <rect x="-2" y="12" width="4" height="9" fill="#7a3f12" stroke="#3b1c06" stroke-width=".8"/>
      <path d="M-2 14.6 L2 13.6 M-2 17.4 L2 16.4 M-2 20 L2 19" stroke="#c98b4a" stroke-width=".7"/>
      <circle cx="0" cy="23.2" r="3" fill="${GOLD}" stroke="${GOLD_DARK}" stroke-width=".9"/>
      <path d="M-3.2 9.2 C-9.4 4 -7.6 -3.4 -3.6 -3.6 C-3.6 0.6 -3.4 4 -3.2 9.2 Z" fill="#3f9a30" stroke="#16450f" stroke-width=".7"/>`;
  }

  // basto: garrote de madera con nudos y hojas
  return `
    <path d="M-7.4 -22 C-11.4 -18 -11 -9 -7.4 -5 C-5.2 -2 -4.2 4 -3.6 10 C-3.2 15 -3.4 19 -2.6 22.6 L2.6 22.6 C3.4 19 3.2 15 3.6 10 C4.2 4 5.2 -2 7.4 -5 C11 -9 11.4 -18 7.4 -22 C3 -24.6 -3 -24.6 -7.4 -22 Z" fill="#a8742f" stroke="#3b2208" stroke-width="1.3"/>
    <path d="M-7.6 -20 C-10 -15 -9 -9 -6 -5.6 C-4 -3 -3 3 -2.6 10 C-2.2 15 -2.4 18.6 -1.8 21.6" fill="none" stroke="#d9a55c" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M5.2 -20 C7.6 -15 7.2 -9.6 5.2 -6.4 M3 4 C3.4 9 3 14 2.2 19" fill="none" stroke="#6b4416" stroke-width="1.2" stroke-linecap="round"/>
    <path d="M-6 -13 L-1 -12 M1 -16 L6 -15 M-5 -8 L0 -7.4" stroke="#6b4416" stroke-width=".9" stroke-linecap="round"/>
    <ellipse cx="0" cy="-22.6" rx="7.4" ry="2.4" fill="#e7c488" stroke="#3b2208" stroke-width=".9"/>
    <ellipse cx="0" cy="-22.6" rx="3.6" ry="1.1" fill="#c99a52"/>
    <ellipse cx="0" cy="22.6" rx="2.9" ry="1.2" fill="#e7c488" stroke="#3b2208" stroke-width=".8"/>
    <path d="M3.8 2 C9.4 -1.6 13.6 -0.4 15 3 C11.6 6.4 7 6 3.8 4.6 Z" fill="#3f9a30" stroke="#16450f" stroke-width=".9"/>
    <path d="M4.6 3.6 L12.6 2.6" stroke="#9be07c" stroke-width=".7"/>
    <path d="M-3.4 10 C-9.2 6.4 -13.4 7.6 -14.6 11 C-11.2 14.4 -6.8 14 -3.4 12.6 Z" fill="#3f9a30" stroke="#16450f" stroke-width=".9"/>
    <path d="M-4.2 11.6 L-12.4 10.6" stroke="#9be07c" stroke-width=".7"/>
    <path d="M-6.8 -3 C-12 -6 -15 -4.6 -15.6 -1.2 C-12.4 1.4 -9 0.8 -6 -0.4 Z" fill="#3f9a30" stroke="#16450f" stroke-width=".9"/>`;
}

interface Slot {
  x: number;
  y: number;
  scale: number;
  rot?: number;
}

const SP_COL_L = 32;
const SP_COL_R = 68;

function spanishLayout(value: number, suit: SpanishSuit): Slot[] {
  const upright = suit === 'oro' || suit === 'copa';

  if (upright) {
    switch (value) {
      case 1:
        return [{ x: 50, y: 80, scale: 2 }];
      case 2:
        return [{ x: 50, y: 52, scale: 1.02 }, { x: 50, y: 108, scale: 1.02 }];
      case 3:
        return [{ x: 50, y: 44, scale: 0.84 }, { x: 50, y: 80, scale: 0.84 }, { x: 50, y: 116, scale: 0.84 }];
      case 4:
        return [
          { x: 33, y: 55, scale: 0.92 }, { x: 67, y: 55, scale: 0.92 },
          { x: 33, y: 105, scale: 0.92 }, { x: 67, y: 105, scale: 0.92 },
        ];
      case 5:
        return [
          { x: 29, y: 50, scale: 0.8 }, { x: 71, y: 50, scale: 0.8 },
          { x: 50, y: 80, scale: 0.8 },
          { x: 29, y: 110, scale: 0.8 }, { x: 71, y: 110, scale: 0.8 },
        ];
      case 6:
        return [
          { x: SP_COL_L, y: 46, scale: 0.78 }, { x: SP_COL_R, y: 46, scale: 0.78 },
          { x: SP_COL_L, y: 80, scale: 0.78 }, { x: SP_COL_R, y: 80, scale: 0.78 },
          { x: SP_COL_L, y: 114, scale: 0.78 }, { x: SP_COL_R, y: 114, scale: 0.78 },
        ];
      default:
        return [
          { x: 29, y: 46, scale: 0.74 }, { x: 71, y: 46, scale: 0.74 },
          { x: 29, y: 80, scale: 0.74 }, { x: 71, y: 80, scale: 0.74 },
          { x: 29, y: 114, scale: 0.74 }, { x: 71, y: 114, scale: 0.74 },
          { x: 50, y: 63, scale: 0.74 },
        ];
    }
  }

  // espadas y bastos: se cruzan en diagonal, como en la baraja real
  const cross = (cx: number, cy: number, scale: number): Slot[] => [
    { x: cx, y: cy, scale, rot: -30 },
    { x: cx, y: cy, scale, rot: 30 },
  ];
  switch (value) {
    case 1:
      return [{ x: 50, y: 80, scale: 2.05 }];
    case 2:
      return cross(50, 80, 1.7);
    case 3:
      return [...cross(50, 80, 1.65), { x: 50, y: 80, scale: 1.65 }];
    case 4:
      return [...cross(50, 52, 1.02), ...cross(50, 108, 1.02)];
    case 5:
      return [...cross(50, 50, 0.98), ...cross(50, 110, 0.98), { x: 50, y: 80, scale: 1.1 }];
    case 6:
      return [...cross(50, 44, 0.78), ...cross(50, 80, 0.78), ...cross(50, 116, 0.78)];
    default:
      return [...cross(50, 44, 0.78), ...cross(50, 80, 0.78), ...cross(50, 116, 0.78), { x: 50, y: 80, scale: 0.95 }];
  }
}

interface FigurePalette {
  main: string;
  sub: string;
  accent: string;
  tint: string;
}

const FIGURE_PALETTE: Record<SpanishSuit, FigurePalette> = {
  oro: { main: '#c8281e', sub: '#e9a915', accent: '#1f4e9c', tint: '#f8e6a8' },
  copa: { main: '#1f4e9c', sub: '#c8281e', accent: '#e9a915', tint: '#f7d9d2' },
  espada: { main: '#1f4e9c', sub: '#e9a915', accent: '#c8281e', tint: '#d8e4f4' },
  basto: { main: '#2f7a2a', sub: '#c8281e', accent: '#e9a915', tint: '#dcebc4' },
};

/** Figura dentro de un cuadro de 72x112 (x 14..86, y 22..134 de la carta). */
function spanishFigure(value: number, suit: SpanishSuit): string {
  const p = FIGURE_PALETTE[suit];
  const item = (x: number, y: number, s: number, r = 0) => place(x, y, s, r, spanishItem(suit));
  const ground = `<rect x="14" y="120" width="72" height="14" fill="#7a9a4a" stroke="${INK}" stroke-width=".6"/><path d="M14 120 L86 120" stroke="${INK}" stroke-width=".8"/>`;
  const bg = `<rect x="14" y="22" width="72" height="112" fill="${p.tint}" stroke="${INK}" stroke-width="1.1"/>`;

  if (value === 12) {
    // REY
    return `${bg}${ground}
      <path d="M26 132 L33 70 Q50 60 67 70 L74 132 Z" fill="${p.main}" stroke="${INK}" stroke-width=".9"/>
      <rect x="46" y="72" width="8" height="60" fill="${p.sub}" stroke="${INK}" stroke-width=".5"/>
      <rect x="26" y="122" width="48" height="10" fill="${p.sub}" stroke="${INK}" stroke-width=".7"/>
      <path d="M33 70 Q50 58 67 70 Q50 82 33 70 Z" fill="#fff" stroke="${INK}" stroke-width=".8"/>
      <g fill="${INK}"><ellipse cx="41" cy="70" rx="1.1" ry="2"/><ellipse cx="47" cy="73" rx="1.1" ry="2"/><ellipse cx="53" cy="73" rx="1.1" ry="2"/><ellipse cx="59" cy="70" rx="1.1" ry="2"/></g>
      <path d="M22 130 L22 56" stroke="#8a5a2b" stroke-width="2.4"/>
      <circle cx="22" cy="53" r="4.4" fill="${p.sub}" stroke="${INK}" stroke-width=".8"/>
      <path d="M22 47.6 L22 44 M19.6 45.8 L24.4 45.8" stroke="${INK}" stroke-width="1.1"/>
      ${item(73, 100, 0.52, 0)}
      <circle cx="22" cy="92" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width=".6"/>
      <circle cx="68" cy="96" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width=".6"/>
      <ellipse cx="40" cy="50" rx="3" ry="5" fill="#e6e1d6" stroke="${INK}" stroke-width=".5"/>
      <ellipse cx="60" cy="50" rx="3" ry="5" fill="#e6e1d6" stroke="${INK}" stroke-width=".5"/>
      <ellipse cx="50" cy="50" rx="10.4" ry="12" fill="${SKIN}" stroke="${INK}" stroke-width=".9"/>
      <path d="M40.6 53 Q40.6 74 50 78 Q59.4 74 59.4 53 Q55 62 50 62 Q45 62 40.6 53 Z" fill="#ece7dc" stroke="${INK}" stroke-width=".8"/>
      <path d="M43.4 55 Q50 59.6 56.6 55 Q50 62 43.4 55 Z" fill="#cfc9bd" stroke="${INK}" stroke-width=".5"/>
      <circle cx="45.8" cy="48" r="1.3" fill="${INK}"/><circle cx="54.2" cy="48" r="1.3" fill="${INK}"/>
      <path d="M42.6 44.4 L47.6 45 M57.4 44.4 L52.4 45" stroke="${INK}" stroke-width="1" fill="none"/>
      <path d="M50 48.6 L48.6 54 L51.6 54" stroke="${SKIN_SHADE}" stroke-width=".9" fill="none"/>
      <path d="M38 40 L39.4 26 L44.4 33.6 L50 24 L55.6 33.6 L60.6 26 L62 40 Z" fill="#f2c230" stroke="${INK}" stroke-width=".9"/>
      <rect x="38" y="37" width="24" height="4.4" fill="${p.main}" stroke="${INK}" stroke-width=".6"/>
      <circle cx="44" cy="39.2" r="1.3" fill="#fff"/><circle cx="50" cy="39.2" r="1.3" fill="${p.accent}"/><circle cx="56" cy="39.2" r="1.3" fill="#fff"/>
      <path d="M50 24 L50 18.6 M47.6 20.8 L52.4 20.8" stroke="${INK}" stroke-width="1.4"/>`;
  }

  if (value === 11) {
    // CABALLO
    return `${bg}${ground}
      <path d="M20 92 C10 96 10 116 14 126" fill="none" stroke="#2b1a0e" stroke-width="4.6" stroke-linecap="round"/>
      <path d="M33 112 L31 130 L37 130 L40 112 Z" fill="#8a4a1f" stroke="${INK}" stroke-width=".8"/>
      <path d="M42 112 L42 130 L48 130 L48 112 Z" fill="#8a4a1f" stroke="${INK}" stroke-width=".8"/>
      <path d="M60 110 L58 124 L64 124 L69 110 Z" fill="#a05a26" stroke="${INK}" stroke-width=".8"/>
      <path d="M66 110 L68 130 L74 130 L73 108 Z" fill="#a05a26" stroke="${INK}" stroke-width=".8"/>
      <g fill="${INK}"><rect x="30.4" y="128" width="7.4" height="3.4"/><rect x="41" y="128" width="7.6" height="3.4"/><rect x="57" y="122" width="7.6" height="3.4"/><rect x="66.4" y="128" width="8" height="3.4"/></g>
      <path d="M62 82 C66 70 66 64 66 58 L80 54 C82 66 78 82 76 100 Z" fill="#9a5b2b" stroke="${INK}" stroke-width=".9"/>
      <ellipse cx="46" cy="96" rx="27" ry="16" fill="#9a5b2b" stroke="${INK}" stroke-width=".9"/>
      <path d="M68 55 L82 50 Q92 53 94 64 Q91 69 86 66 L80 62 Z" fill="#9a5b2b" stroke="${INK}" stroke-width=".9"/>
      <path d="M70 55 L72 47 L76 53 Z" fill="#7a431a" stroke="${INK}" stroke-width=".7"/>
      <circle cx="82" cy="57" r="1.3" fill="${INK}"/>
      <path d="M66 56 C58 66 58 82 61 94" fill="none" stroke="#2b1a0e" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M32 84 L60 84 L58 102 L34 102 Z" fill="${p.sub}" stroke="${INK}" stroke-width=".8"/>
      <path d="M34 90 L58 90" stroke="${p.main}" stroke-width="2"/>
      <path d="M40 84 L40 56 Q50 50 58 58 L60 84 Z" fill="${p.main}" stroke="${INK}" stroke-width=".9"/>
      <rect x="40" y="76" width="20" height="3.6" fill="${p.sub}" stroke="${INK}" stroke-width=".5"/>
      <path d="M50 66 L36 74" stroke="${p.main}" stroke-width="6" stroke-linecap="round"/>
      <path d="M50 66 L36 74" stroke="${INK}" stroke-width=".6" stroke-linecap="round" opacity=".5"/>
      ${item(28, 66, 0.55, -18)}
      <circle cx="36" cy="74" r="3" fill="${SKIN}" stroke="${INK}" stroke-width=".6"/>
      <ellipse cx="50" cy="46" rx="8.4" ry="9.4" fill="${SKIN}" stroke="${INK}" stroke-width=".9"/>
      <circle cx="47" cy="45.4" r="1.1" fill="${INK}"/><circle cx="53.6" cy="45.4" r="1.1" fill="${INK}"/>
      <path d="M50 46.4 L49 51 L51.4 51" stroke="${SKIN_SHADE}" stroke-width=".8" fill="none"/>
      <path d="M47.6 52.4 Q50.4 54 53.2 52.4" stroke="${INK}" stroke-width=".8" fill="none"/>
      <path d="M38 40 Q50 36 62 40 Q50 44 38 40 Z" fill="${p.accent}" stroke="${INK}" stroke-width=".8"/>
      <path d="M42 39 Q42 26 50 26 Q58 26 58 39 Z" fill="${p.main}" stroke="${INK}" stroke-width=".9"/>
      <path d="M57 30 Q68 20 72 32" stroke="${p.sub}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }

  // SOTA (10)
  return `${bg}${ground}
    <path d="M40 112 L40 126 L47.4 126 L47.4 112 Z" fill="${p.accent}" stroke="${INK}" stroke-width=".8"/>
    <path d="M52.6 112 L52.6 126 L60 126 L60 112 Z" fill="${p.sub}" stroke="${INK}" stroke-width=".8"/>
    <path d="M38 126 L47.8 126 L47.8 131.6 L34 131.6 Z M52.2 126 L62 126 L66 131.6 L52.2 131.6 Z" fill="${INK}"/>
    <path d="M34 114 L38 74 Q50 68 62 74 L66 114 Z" fill="${p.main}" stroke="${INK}" stroke-width=".9"/>
    <path d="M50 70 Q58 70 62 74 L66 114 L50 114 Z" fill="${p.accent}" stroke="${INK}" stroke-width=".7"/>
    <path d="M50 70 L50 114" stroke="${INK}" stroke-width=".6"/>
    <rect x="35" y="94" width="30" height="5" fill="${p.sub}" stroke="${INK}" stroke-width=".7"/>
    <rect x="47" y="93.4" width="6" height="6.2" fill="#f2c230" stroke="${INK}" stroke-width=".6"/>
    <path d="M42 72 Q50 80 58 72 L58 76 Q50 84 42 76 Z" fill="#fff" stroke="${INK}" stroke-width=".7"/>
    <path d="M35 80 L26 94" stroke="${p.main}" stroke-width="7" stroke-linecap="round"/>
    <path d="M65 80 L68 98" stroke="${p.accent}" stroke-width="7" stroke-linecap="round"/>
    ${item(24, 84, 0.58, -8)}
    <circle cx="26" cy="96" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width=".6"/>
    <circle cx="68" cy="100" r="3.2" fill="${SKIN}" stroke="${INK}" stroke-width=".6"/>
    <path d="M40.6 58 Q39 44 50 43 Q61 44 59.4 58 L59.6 66 Q57 61 54 60 L46 60 Q43 61 40.4 66 Z" fill="#7a3f12" stroke="${INK}" stroke-width=".8"/>
    <ellipse cx="50" cy="55" rx="9.2" ry="10.4" fill="${SKIN}" stroke="${INK}" stroke-width=".9"/>
    <path d="M41.6 50 Q50 43 58.4 50 Q50 47.6 41.6 50 Z" fill="#7a3f12"/>
    <circle cx="46.2" cy="54.4" r="1.2" fill="${INK}"/><circle cx="53.8" cy="54.4" r="1.2" fill="${INK}"/>
    <path d="M50 55.2 L49 59.6 L51.2 59.6" stroke="${SKIN_SHADE}" stroke-width=".8" fill="none"/>
    <path d="M47 62.6 Q50 64.4 53 62.6" stroke="${p.main}" stroke-width="1" fill="none"/>
    <path d="M35 46 Q35 32 51 32 Q66 32 65 46 Q50 40 35 46 Z" fill="${p.accent}" stroke="${INK}" stroke-width=".9"/>
    <path d="M38 44.6 Q50 39.6 62 44.6" fill="none" stroke="${p.sub}" stroke-width="2"/>
    <path d="M60 36 Q74 24 76 40" stroke="${p.sub}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M60 36 Q72 27 74 38" stroke="#fff" stroke-width=".8" fill="none" stroke-linecap="round" opacity=".7"/>`;
}

/** Corona/cinta decorativa para los ases. */
function aceOrnament(suit: SpanishSuit): string {
  let leaves = '';
  for (let i = 0; i < 9; i++) {
    const a = 205 + i * 16;
    const rad = (a * Math.PI) / 180;
    const x = 50 + Math.cos(rad) * 40;
    const y = 80 + Math.sin(rad) * 44;
    leaves += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="2.2" ry="5" transform="rotate(${a + 90} ${x.toFixed(1)} ${y.toFixed(1)})" fill="#4a9a35" stroke="#16450f" stroke-width=".5"/>`;
    const a2 = 335 - i * 16;
    const rad2 = (a2 * Math.PI) / 180;
    const x2 = 50 + Math.cos(rad2) * 40;
    const y2 = 80 + Math.sin(rad2) * 44;
    leaves += `<ellipse cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" rx="2.2" ry="5" transform="rotate(${a2 + 90} ${x2.toFixed(1)} ${y2.toFixed(1)})" fill="#4a9a35" stroke="#16450f" stroke-width=".5"/>`;
  }
  const ribbonColor = suit === 'copa' || suit === 'oro' ? '#c8281e' : '#1f4e9c';
  return `${leaves}
    <path d="M18 124 Q34 116 50 122 Q66 116 82 124 L78 132 Q66 126 50 131 Q34 126 22 132 Z" fill="${ribbonColor}" stroke="${INK}" stroke-width=".9"/>
    <path d="M50 122 L50 131" stroke="${INK}" stroke-width=".5" opacity=".5"/>`;
}

function spanishCornerIndex(value: number, suit: SpanishSuit): string {
  const colors: Record<SpanishSuit, string> = {
    oro: '#a15d05',
    copa: '#b01d14',
    espada: '#1d3f86',
    basto: '#256a1f',
  };
  const fontSize = String(value).length > 1 ? 17 : 21;
  return `<text x="11" y="21" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${fontSize}" fill="${colors[suit]}">${value}</text>${place(11, 36, 0.3, 0, spanishItem(suit))}`;
}

export function spanishCardUri(card: SpanishCard): string {
  return memo(`es:${card.suit}:${card.value}`, () => {
    let center = '';
    if (card.value >= 10) {
      center = spanishFigure(card.value, card.suit);
    } else {
      const orn = card.value === 1 ? aceOrnament(card.suit) : '';
      center =
        orn +
        spanishLayout(card.value, card.suit)
          .map((s) => place(s.x, s.y, s.scale, s.rot ?? 0, spanishItem(card.suit)))
          .join('');
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 156">
      <rect x=".8" y=".8" width="98.4" height="154.4" rx="6" fill="#fbf2d9" stroke="${INK}" stroke-width="1.5"/>
      <rect x="3.6" y="3.6" width="92.8" height="148.8" rx="3.5" fill="none" stroke="#b08a3a" stroke-width=".7"/>
      ${center}
      ${spanishCornerIndex(card.value, card.suit)}
      <g transform="rotate(180 50 78)">${spanishCornerIndex(card.value, card.suit)}</g>
    </svg>`;
  });
}

export function spanishBackUri(): string {
  return memo('es:back', () => {
    let lattice = '';
    for (let i = -160; i <= 160; i += 10) {
      lattice += `<path d="M${i} 0 L${i + 150} 150 M${i + 150} 0 L${i} 150" stroke="#f2c230" stroke-width=".8" opacity=".55"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 156">
      <defs><clipPath id="bk"><rect x="9" y="9" width="82" height="138" rx="2"/></clipPath></defs>
      <rect x=".8" y=".8" width="98.4" height="154.4" rx="6" fill="#fbf2d9" stroke="${INK}" stroke-width="1.5"/>
      <rect x="5" y="5" width="90" height="146" rx="3" fill="#8e1a12" stroke="${INK}" stroke-width=".8"/>
      <g clip-path="url(#bk)">${lattice}</g>
      <rect x="9" y="9" width="82" height="138" rx="2" fill="none" stroke="#f2c230" stroke-width="1.6"/>
      <circle cx="50" cy="78" r="26" fill="#8e1a12" stroke="#f2c230" stroke-width="1.8"/>
      <circle cx="50" cy="78" r="20" fill="#1f3d8f" stroke="#fbf2d9" stroke-width="1"/>
      ${place(50, 78, 0.62, 0, spanishItem('oro'))}
      ${place(50, 30, 0.34, 0, spanishItem('copa'))}
      ${place(50, 126, 0.34, 180, spanishItem('copa'))}
    </svg>`;
  });
}
