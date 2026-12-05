import { EnvidoCallKind, SpanishCard, SpanishSuit, TrucoTeam } from '../types/minigames';

const SPANISH_SUITS: SpanishSuit[] = ['espada', 'basto', 'oro', 'copa'];
const SPANISH_VALUES: SpanishCard['value'][] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12];

export function createSpanishDeck(): SpanishCard[] {
  const deck: SpanishCard[] = [];
  for (const suit of SPANISH_SUITS) {
    for (const value of SPANISH_VALUES) {
      deck.push({ value, suit });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = deck[i];
    deck[i] = deck[j];
    deck[j] = tmp;
  }
  return deck;
}

/**
 * Official Argentine Truco hierarchy (higher = stronger):
 * 1 Espada (14) > 1 Basto (13) > 7 Espada (12) > 7 Oro (11) > 3 (10) > 2 (9) >
 * 1 Copa/Oro (8) > 12 (7) > 11 (6) > 10 (5) > 7 Copa/Basto (4) > 6 (3) > 5 (2) > 4 (1)
 */
export function getTrucoPower(card: SpanishCard): number {
  if (card.value === 1 && card.suit === 'espada') return 14;
  if (card.value === 1 && card.suit === 'basto') return 13;
  if (card.value === 7 && card.suit === 'espada') return 12;
  if (card.value === 7 && card.suit === 'oro') return 11;
  if (card.value === 3) return 10;
  if (card.value === 2) return 9;
  if (card.value === 1) return 8; // 1 de Copa / 1 de Oro
  if (card.value === 12) return 7;
  if (card.value === 11) return 6;
  if (card.value === 10) return 5;
  if (card.value === 7) return 4; // 7 de Copa / 7 de Basto
  if (card.value === 6) return 3;
  if (card.value === 5) return 2;
  return 1; // 4
}

function getCardEnvidoValue(card: SpanishCard): number {
  return card.value >= 10 ? 0 : card.value;
}

export function calculateEnvidoScore(cards: SpanishCard[]): number {
  if (cards.length === 0) return 0;
  const bySuit = new Map<SpanishSuit, number[]>();
  for (const c of cards) {
    const arr = bySuit.get(c.suit) ?? [];
    arr.push(getCardEnvidoValue(c));
    bySuit.set(c.suit, arr);
  }

  let best = 0;
  for (const vals of bySuit.values()) {
    if (vals.length >= 2) {
      vals.sort((a, b) => b - a);
      best = Math.max(best, 20 + vals[0] + vals[1]);
    } else {
      best = Math.max(best, vals[0]);
    }
  }
  return best;
}

export function calculateEnvidoStakes(
  chain: EnvidoCallKind[],
  targetPoints: 15 | 30,
  teamAScore: number,
  teamBScore: number
): { acceptedPoints: number; declinedPoints: number } {
  if (chain.length === 0) return { acceptedPoints: 0, declinedPoints: 0 };

  let sum = 0;
  let prevSum = 0;
  for (let i = 0; i < chain.length; i++) {
    prevSum = sum;
    const call = chain[i];
    if (call === 'envido') sum += 2;
    else if (call === 'real_envido') sum += 3;
    else {
      // Falta Envido: points needed by the leading team to win the match
      const falta = Math.max(1, targetPoints - Math.max(teamAScore, teamBScore));
      sum = falta;
    }
  }

  return {
    acceptedPoints: sum,
    declinedPoints: chain.length === 1 ? 1 : prevSum,
  };
}

/**
 * Resolves whether a Truco hand already has a winner after `roundWinners` updates,
 * handling all official Parda (tie) combinations.
 */
export function resolveTrucoHandWinner(
  roundWinners: Array<TrucoTeam | 'tie' | null>,
  manoTeam: TrucoTeam
): TrucoTeam | null {
  const r1 = roundWinners[0];
  const r2 = roundWinners[1];
  const r3 = roundWinners[2];

  if (r1 === null) return null;

  // After round 2
  if (r2 !== null) {
    if (r1 === 'A' && r2 === 'A') return 'A';
    if (r1 === 'B' && r2 === 'B') return 'B';
    if ((r1 === 'A' || r1 === 'B') && r2 === 'tie') return r1;
    if (r1 === 'tie' && (r2 === 'A' || r2 === 'B')) return r2;
  }

  // After round 3
  if (r3 !== null) {
    if (r3 === 'A' || r3 === 'B') return r3;
    // r3 is 'tie'
    if (r1 === 'A' || r1 === 'B') return r1;
    if (r2 === 'A' || r2 === 'B') return r2;
    return manoTeam; // All 3 tied -> Mano wins
  }

  return null;
}

export function formatTrucoCallLabel(call: EnvidoCallKind | 'truco' | 'retruco' | 'vale_cuatro'): string {
  switch (call) {
    case 'envido':
      return '¡ENVIDO!';
    case 'real_envido':
      return '¡REAL ENVIDO!';
    case 'falta_envido':
      return '¡FALTA ENVIDO!';
    case 'truco':
      return '¡TRUCO!';
    case 'retruco':
      return '¡RETRUCO!';
    case 'vale_cuatro':
      return '¡QUIERO VALE CUATRO!';
  }
}
