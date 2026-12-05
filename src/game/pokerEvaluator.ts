import { PlayingCard } from '../types/minigames';

export interface PokerEvalResult {
  category: number; // 0 High Card .. 8 Straight Flush
  tiebreakers: number[];
  label: string;
}

function cardValue(rank: number): number {
  return rank === 1 ? 14 : rank;
}

function evaluateFiveCards(cards: PlayingCard[]): PokerEvalResult {
  const vals = cards.map((c) => cardValue(c.rank)).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);
  const isFlush = suits.every((s) => s === suits[0]);

  const counts = new Map<number, number>();
  for (const v of vals) {
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }

  // Sort groups by (count desc, value desc)
  const groups = Array.from(counts.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  // Check Straight (including Ace-low 14,5,4,3,2 -> high = 5)
  const uniqueDesc = Array.from(new Set(vals)).sort((a, b) => b - a);
  let straightHigh = 0;
  if (uniqueDesc.length === 5) {
    if (uniqueDesc[0] - uniqueDesc[4] === 4) {
      straightHigh = uniqueDesc[0];
    } else if (
      uniqueDesc[0] === 14 &&
      uniqueDesc[1] === 5 &&
      uniqueDesc[2] === 4 &&
      uniqueDesc[3] === 3 &&
      uniqueDesc[4] === 2
    ) {
      straightHigh = 5;
    }
  }

  if (isFlush && straightHigh > 0) {
    return {
      category: 8,
      tiebreakers: [straightHigh],
      label: straightHigh === 14 ? 'Escalera Real' : 'Escalera de Color',
    };
  }

  if (groups[0][1] === 4) {
    return {
      category: 7,
      tiebreakers: [groups[0][0], groups[1][0]],
      label: 'Póker',
    };
  }

  if (groups[0][1] === 3 && groups[1][1] === 2) {
    return {
      category: 6,
      tiebreakers: [groups[0][0], groups[1][0]],
      label: 'Full House',
    };
  }

  if (isFlush) {
    return {
      category: 5,
      tiebreakers: vals,
      label: 'Color',
    };
  }

  if (straightHigh > 0) {
    return {
      category: 4,
      tiebreakers: [straightHigh],
      label: 'Escalera',
    };
  }

  if (groups[0][1] === 3) {
    return {
      category: 3,
      tiebreakers: [groups[0][0], groups[1][0], groups[2][0]],
      label: 'Trío',
    };
  }

  if (groups[0][1] === 2 && groups[1][1] === 2) {
    return {
      category: 2,
      tiebreakers: [groups[0][0], groups[1][0], groups[2][0]],
      label: 'Doble Par',
    };
  }

  if (groups[0][1] === 2) {
    return {
      category: 1,
      tiebreakers: [groups[0][0], groups[1][0], groups[2][0], groups[3][0]],
      label: 'Par',
    };
  }

  return {
    category: 0,
    tiebreakers: vals,
    label: 'Carta Alta',
  };
}

export function comparePokerEval(a: PokerEvalResult, b: PokerEvalResult): number {
  if (a.category !== b.category) return a.category - b.category;
  const len = Math.max(a.tiebreakers.length, b.tiebreakers.length);
  for (let i = 0; i < len; i++) {
    const diff = (a.tiebreakers[i] ?? 0) - (b.tiebreakers[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function evaluateBestPokerHand(cards: PlayingCard[]): PokerEvalResult {
  if (cards.length < 5) {
    const vals = cards.map((c) => cardValue(c.rank)).sort((a, b) => b - a);
    return { category: 0, tiebreakers: vals, label: 'Carta Alta' };
  }

  let best: PokerEvalResult | null = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const candidate = evaluateFiveCards([
              cards[a],
              cards[b],
              cards[c],
              cards[d],
              cards[e],
            ]);
            if (!best || comparePokerEval(candidate, best) > 0) {
              best = candidate;
            }
          }
        }
      }
    }
  }

  return best!;
}
