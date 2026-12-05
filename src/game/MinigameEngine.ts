import { EconomyManager, EconomyOutcome } from './EconomyManager';
import { GameRegistry } from './GameRegistry';
import { comparePokerEval, evaluateBestPokerHand } from './pokerEvaluator';
import { getAvatarPalette } from './sprites';
import {
  calculateEnvidoScore,
  calculateEnvidoStakes,
  createSpanishDeck,
  formatTrucoCallLabel,
  getTrucoPower,
  resolveTrucoHandWinner,
} from './trucoRules';
import { AVATAR_PALETTES, PlayerState, RoomSettings, StationId } from '../types/casino';
import {
  ActiveGamesSnapshot,
  BlackjackGameState,
  EnvidoCallKind,
  EUROPEAN_WHEEL_ORDER,
  HILO_MULTIPLIERS,
  HiLoGameState,
  HorseRacingGameState,
  MinigameActionPayload,
  PlayingCard,
  PokerGameState,
  PokerSeat,
  RACING_HORSES,
  ROULETTE_RED_NUMBERS,
  RouletteBet,
  RouletteGameState,
  SlotSymbol,
  SlotsGameState,
  SpanishCard,
  Suit,
  TrucoCallKind,
  TrucoGameState,
  TrucoTeam,
} from '../types/minigames';

const SLOT_SYMBOLS: SlotSymbol[] = ['CHERRY', 'BAR', 'BELL', 'DIAMOND', 'SEVEN'];
const SLOT_WEIGHTS: SlotSymbol[] = [
  'CHERRY', 'CHERRY', 'CHERRY', 'CHERRY',
  'BAR', 'BAR', 'BAR',
  'BELL', 'BELL', 'BELL',
  'DIAMOND', 'DIAMOND',
  'SEVEN',
];

const BOT_PROFILES = [
  { name: 'Bot Don Carlos', colorId: AVATAR_PALETTES[1].id },
  { name: 'Bot Reina Sofía', colorId: AVATAR_PALETTES[4].id },
  { name: 'Bot El Gaucho', colorId: AVATAR_PALETTES[5].id },
];

function randomSlotSymbol(): SlotSymbol {
  return SLOT_WEIGHTS[Math.floor(Math.random() * SLOT_WEIGHTS.length)];
}

export function evaluateSlotsPayout(reels: [SlotSymbol, SlotSymbol, SlotSymbol], bet: number): number {
  const [a, b, c] = reels;
  if (a === b && b === c) {
    if (a === 'SEVEN') return bet * 20;
    if (a === 'DIAMOND') return bet * 10;
    return bet * 5;
  }
  const cherryCount = reels.filter((s) => s === 'CHERRY').length;
  if (cherryCount >= 2) {
    return bet * 2;
  }
  return 0;
}

export function createShuffledDeck(): PlayingCard[] {
  const suits: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
  const deck: PlayingCard[] = [];
  for (const suit of suits) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ rank, suit });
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

export function evaluateBlackjackHand(cards: PlayingCard[]): {
  total: number;
  isBust: boolean;
  isNaturalBlackjack: boolean;
} {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 1) {
      aces += 1;
      total += 11;
    } else if (c.rank >= 10) {
      total += 10;
    } else {
      total += c.rank;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return {
    total,
    isBust: total > 21,
    isNaturalBlackjack: cards.length === 2 && total === 21,
  };
}

export function evaluateRouletteBet(bet: RouletteBet, winningNumber: number): number {
  if (bet.kind === 'straight') {
    return bet.number === winningNumber ? bet.amount * 36 : 0;
  }
  if (winningNumber === 0) return 0;

  const isRed = ROULETTE_RED_NUMBERS.has(winningNumber);
  switch (bet.kind) {
    case 'red':
      return isRed ? bet.amount * 2 : 0;
    case 'black':
      return !isRed ? bet.amount * 2 : 0;
    case 'even':
      return winningNumber % 2 === 0 ? bet.amount * 2 : 0;
    case 'odd':
      return winningNumber % 2 === 1 ? bet.amount * 2 : 0;
    case 'low':
      return winningNumber >= 1 && winningNumber <= 18 ? bet.amount * 2 : 0;
    case 'high':
      return winningNumber >= 19 && winningNumber <= 36 ? bet.amount * 2 : 0;
    case 'dozen1':
      return winningNumber >= 1 && winningNumber <= 12 ? bet.amount * 3 : 0;
    case 'dozen2':
      return winningNumber >= 13 && winningNumber <= 24 ? bet.amount * 3 : 0;
    case 'dozen3':
      return winningNumber >= 25 && winningNumber <= 36 ? bet.amount * 3 : 0;
    default:
      return 0;
  }
}

export interface PrivateHandPush {
  playerId: string;
  stationId: 'poker' | 'truco';
  pokerCards?: PlayingCard[];
  trucoCards?: SpanishCard[];
  envidoScore?: number;
}

export interface MinigameEngineCallbacks {
  onEconomyOutcome: (player: PlayerState, outcome: EconomyOutcome) => void;
  onNotify: (playerId: string | undefined, text: string, tone: 'info' | 'gold' | 'alert') => void;
  onSendPrivateHand: (push: PrivateHandPush) => void;
  onSfx: (kind: 'confirm' | 'cancel' | 'coins' | 'tick') => void;
  onStateDirty: () => void;
}

export class MinigameEngine {
  slots: SlotsGameState;
  high_low: HiLoGameState;
  blackjack: BlackjackGameState;
  roulette: RouletteGameState;
  horse_racing: HorseRacingGameState;
  poker: PokerGameState;
  truco: TrucoGameState;

  // Authoritative private cards (NEVER serialized into public STATE_SYNC)
  private pokerHoleCards = new Map<string, PlayingCard[]>();
  private pokerDeck: PlayingCard[] = [];
  private trucoHands = new Map<string, SpanishCard[]>();

  private bjLastDealerStepAt = 0;
  private horseLastSurgeAt = 0;
  private pokerBotThinkAt = 0;
  private trucoBotThinkAt = 0;

  constructor() {
    this.slots = this.createInitialSlots();
    this.high_low = this.createInitialHiLo();
    this.blackjack = this.createInitialBlackjack();
    this.roulette = this.createInitialRoulette();
    this.horse_racing = this.createInitialHorseRacing();
    this.poker = this.createInitialPoker();
    this.truco = this.createInitialTruco();
  }

  private createInitialSlots(): SlotsGameState {
    return {
      phase: 'idle',
      activePlayerId: null,
      activePlayerName: null,
      betAmount: 50,
      reels: ['SEVEN', 'DIAMOND', 'SEVEN'],
      targetReels: ['SEVEN', 'DIAMOND', 'SEVEN'],
      reelStopped: [true, true, true],
      spinStartedAt: 0,
      lastPayout: 0,
      lastMessage: 'Elige tu apuesta y pulsa GIRAR',
    };
  }

  private createInitialHiLo(): HiLoGameState {
    return {
      phase: 'betting',
      activePlayerId: null,
      activePlayerName: null,
      betAmount: 50,
      streak: 0,
      multiplier: 1,
      currentCard: null,
      previousCards: [],
      deck: createShuffledDeck(),
      lastOutcome: null,
      lastMessage: 'Elige tu apuesta para repartir la primera carta',
    };
  }

  private createInitialBlackjack(): BlackjackGameState {
    return {
      phase: 'betting',
      seats: [],
      dealerCards: [],
      dealerRevealed: false,
      activeSeatIndex: -1,
      deck: createShuffledDeck(),
      betTimerEndsAt: null,
      payoutTimerEndsAt: null,
      statusMessage: 'Esperando apuestas en la mesa de Blackjack',
    };
  }

  private createInitialRoulette(): RouletteGameState {
    return {
      phase: 'betting',
      bets: [],
      readyPlayerIds: [],
      betTimerEndsAt: null,
      spinStartedAt: 0,
      spinDurationMs: 4200,
      winningNumber: null,
      history: [],
      statusMessage: 'Realiza tus apuestas sobre el paño europeo',
    };
  }

  private createInitialHorseRacing(): HorseRacingGameState {
    return {
      phase: 'betting',
      bets: [],
      readyPlayerIds: [],
      betTimerEndsAt: null,
      progress: [0, 0, 0, 0, 0],
      speeds: [14, 13, 12, 11, 10],
      winnerHorseId: null,
      resultTimerEndsAt: null,
      statusMessage: 'Elige tu caballo favorito y apuesta antes de la largada',
    };
  }

  private createInitialPoker(): PokerGameState {
    return {
      phase: 'waiting',
      seats: [],
      dealerIndex: 0,
      activeTurnIndex: -1,
      smallBlind: 10,
      bigBlind: 20,
      pot: 0,
      currentBet: 0,
      minRaise: 20,
      communityCards: [],
      turnEndsAt: null,
      nextHandAt: null,
      statusMessage: 'Siéntate y agrega bots o espera jugadores para repartir',
    };
  }

  private createInitialTruco(): TrucoGameState {
    return {
      phase: 'lobby',
      mode: '1v1',
      targetPoints: 15,
      entryAnte: 100,
      pot: 0,
      seats: [],
      teamAScore: 0,
      teamBScore: 0,
      manoSeatIndex: 0,
      turnSeatIndex: 0,
      currentRound: 0,
      roundsPlayed: [[], [], []],
      roundWinners: [null, null, null],
      trucoLevel: 1,
      trucoOwnerTeam: null,
      envidoResolved: false,
      pendingCall: null,
      winnerTeam: null,
      nextHandAt: null,
      statusMessage: 'Configura el duelo (1v1 o 2v2) e inicia la partida',
    };
  }

  resetAll(): void {
    this.slots = this.createInitialSlots();
    this.high_low = this.createInitialHiLo();
    this.blackjack = this.createInitialBlackjack();
    this.roulette = this.createInitialRoulette();
    this.horse_racing = this.createInitialHorseRacing();
    this.poker = this.createInitialPoker();
    this.truco = this.createInitialTruco();
    this.pokerHoleCards.clear();
    this.trucoHands.clear();
  }

  getPrivateHandForPlayer(
    playerId: string,
    stationId: 'poker' | 'truco'
  ): { pokerCards?: PlayingCard[]; trucoCards?: SpanishCard[]; envidoScore?: number } {
    if (stationId === 'poker') {
      return { pokerCards: [...(this.pokerHoleCards.get(playerId) ?? [])] };
    }
    const cards = this.trucoHands.get(playerId) ?? [];
    return {
      trucoCards: [...cards],
      envidoScore: calculateEnvidoScore(cards),
    };
  }

  getSnapshot(): ActiveGamesSnapshot {
    const now = performance.now();
    return {
      slots: {
        ...this.slots,
        reels: [...this.slots.reels],
        targetReels: [...this.slots.targetReels],
        reelStopped: [...this.slots.reelStopped],
      },
      high_low: {
        ...this.high_low,
        previousCards: [...this.high_low.previousCards],
        deck: [],
      },
      blackjack: {
        ...this.blackjack,
        seats: this.blackjack.seats.map((s) => ({ ...s, cards: [...s.cards] })),
        dealerCards: this.blackjack.dealerRevealed
          ? [...this.blackjack.dealerCards]
          : this.blackjack.dealerCards.slice(0, 1),
        deck: [],
      },
      roulette: {
        ...this.roulette,
        bets: [...this.roulette.bets],
        readyPlayerIds: [...this.roulette.readyPlayerIds],
        history: [...this.roulette.history],
      },
      horse_racing: {
        ...this.horse_racing,
        bets: [...this.horse_racing.bets],
        readyPlayerIds: [...this.horse_racing.readyPlayerIds],
        progress: [...this.horse_racing.progress],
        speeds: [...this.horse_racing.speeds],
      },
      poker: {
        ...this.poker,
        communityCards: [...this.poker.communityCards],
        seats: this.poker.seats.map((s) => ({
          ...s,
          // NEVER expose hidden hole cards in public snapshot except at showdown for non-folded players!
          revealedCards:
            this.poker.phase === 'showdown' && !s.folded
              ? [...(this.pokerHoleCards.get(s.playerId) ?? [])]
              : [],
        })),
      },
      truco: {
        ...this.truco,
        roundsPlayed: [
          [...this.truco.roundsPlayed[0]],
          [...this.truco.roundsPlayed[1]],
          [...this.truco.roundsPlayed[2]],
        ],
        roundWinners: [...this.truco.roundWinners],
        seats: this.truco.seats.map((s) => ({
          ...s,
          speechBubble: s.speechExpiresAt > now ? s.speechBubble : null,
        })),
      },
    };
  }

  onPlayerEnter(
    player: PlayerState,
    stationId: StationId,
    cb?: MinigameEngineCallbacks
  ): void {
    if (stationId === 'slots') {
      if (!this.slots.activePlayerId || this.slots.phase !== 'spinning') {
        this.slots.activePlayerId = player.id;
        this.slots.activePlayerName = player.name;
      }
    } else if (stationId === 'high_low') {
      if (
        !this.high_low.activePlayerId ||
        this.high_low.phase === 'betting' ||
        this.high_low.phase === 'result'
      ) {
        this.high_low = {
          ...this.createInitialHiLo(),
          activePlayerId: player.id,
          activePlayerName: player.name,
        };
      }
    } else if (stationId === 'blackjack') {
      const existing = this.blackjack.seats.find((s) => s.playerId === player.id);
      if (!existing && this.blackjack.seats.length < 4) {
        this.blackjack.seats.push({
          playerId: player.id,
          playerName: player.name,
          colorId: player.colorId,
          bet: 0,
          cards: [],
          status: 'waiting_bet',
          resultText: '',
          payout: 0,
        });
      }
    } else if (stationId === 'poker') {
      const existing = this.poker.seats.find((s) => s.playerId === player.id);
      if (!existing && this.poker.seats.length < 6) {
        this.poker.seats.push({
          playerId: player.id,
          playerName: player.name,
          colorId: player.colorId,
          isBot: false,
          botChips: 0,
          revealedCards: [],
          hasCards: false,
          roundBet: 0,
          totalContribution: 0,
          folded: this.poker.phase !== 'waiting',
          allIn: false,
          actedThisRound: false,
          lastAction: this.poker.phase !== 'waiting' ? 'Esperando mano' : '',
          handLabel: '',
          isWinner: false,
          wonAmount: 0,
        });
      } else if (existing && this.poker.phase !== 'waiting' && cb) {
        cb.onSendPrivateHand({
          playerId: player.id,
          stationId: 'poker',
          pokerCards: [...(this.pokerHoleCards.get(player.id) ?? [])],
        });
      }
    } else if (stationId === 'truco') {
      const existing = this.truco.seats.find((s) => s.playerId === player.id);
      const maxSeats = this.truco.mode === '1v1' ? 2 : 4;
      if (!existing && this.truco.phase === 'lobby' && this.truco.seats.length < maxSeats) {
        const team: TrucoTeam = this.truco.seats.length % 2 === 0 ? 'A' : 'B';
        this.truco.seats.push({
          playerId: player.id,
          playerName: player.name,
          colorId: player.colorId,
          team,
          isBot: false,
          hasPaidAnte: false,
          cardCount: 0,
          speechBubble: null,
          speechExpiresAt: 0,
        });
      } else if (existing && this.truco.phase === 'playing' && cb) {
        const cards = this.trucoHands.get(player.id) ?? [];
        cb.onSendPrivateHand({
          playerId: player.id,
          stationId: 'truco',
          trucoCards: [...cards],
          envidoScore: calculateEnvidoScore(cards),
        });
      }
    }
  }

  canPlayerExit(playerId: string, stationId: StationId): { ok: boolean; reason?: string } {
    if (stationId === 'slots') {
      if (this.slots.phase === 'spinning' && this.slots.activePlayerId === playerId) {
        return { ok: false, reason: 'Espera a que se detengan los rodillos.' };
      }
    } else if (stationId === 'high_low') {
      if (this.high_low.phase === 'playing' && this.high_low.activePlayerId === playerId) {
        return { ok: false, reason: 'Cobra tu racha o termina la mano antes de salir.' };
      }
    } else if (stationId === 'blackjack') {
      const seat = this.blackjack.seats.find((s) => s.playerId === playerId);
      if (seat && this.blackjack.phase !== 'betting' && this.blackjack.phase !== 'payout' && seat.bet > 0) {
        return { ok: false, reason: 'Espera a que termine la mano actual de Blackjack.' };
      }
      if (this.blackjack.phase === 'betting' && seat && seat.bet > 0) {
        return { ok: false, reason: 'Ya realizaste una apuesta para esta mano.' };
      }
    } else if (stationId === 'roulette') {
      const hasBet = this.roulette.bets.some((b) => b.playerId === playerId);
      if (hasBet && (this.roulette.phase === 'betting' || this.roulette.phase === 'spinning')) {
        return { ok: false, reason: 'Tienes fichas activas sobre el paño de Ruleta.' };
      }
    } else if (stationId === 'horse_racing') {
      const hasBet = this.horse_racing.bets.some((b) => b.playerId === playerId);
      if (hasBet && (this.horse_racing.phase === 'betting' || this.horse_racing.phase === 'racing')) {
        return { ok: false, reason: 'Tienes una apuesta activa en la carrera.' };
      }
    } else if (stationId === 'poker') {
      const seat = this.poker.seats.find((s) => s.playerId === playerId);
      if (
        seat &&
        this.poker.phase !== 'waiting' &&
        this.poker.phase !== 'showdown' &&
        !seat.folded &&
        seat.totalContribution > 0
      ) {
        return { ok: false, reason: 'Retírate (Fold) o termina la mano antes de salir.' };
      }
    } else if (stationId === 'truco') {
      const seat = this.truco.seats.find((s) => s.playerId === playerId);
      if (seat && (this.truco.phase === 'playing' || this.truco.phase === 'hand_result')) {
        return { ok: false, reason: 'Termina la partida de Truco (o ve al mazo) antes de salir.' };
      }
    }
    return { ok: true };
  }

  onPlayerExit(playerId: string, stationId: StationId): void {
    if (stationId === 'slots' && this.slots.activePlayerId === playerId && this.slots.phase !== 'spinning') {
      const remaining = GameRegistry.getOccupants('slots').filter((id) => id !== playerId);
      this.slots.activePlayerId = remaining[0] ?? null;
    } else if (stationId === 'high_low' && this.high_low.activePlayerId === playerId && this.high_low.phase !== 'playing') {
      this.high_low = this.createInitialHiLo();
    } else if (stationId === 'blackjack') {
      this.blackjack.seats = this.blackjack.seats.filter((s) => s.playerId !== playerId);
    } else if (stationId === 'roulette') {
      this.roulette.readyPlayerIds = this.roulette.readyPlayerIds.filter((id) => id !== playerId);
    } else if (stationId === 'horse_racing') {
      this.horse_racing.readyPlayerIds = this.horse_racing.readyPlayerIds.filter((id) => id !== playerId);
    } else if (stationId === 'poker') {
      this.poker.seats = this.poker.seats.filter((s) => s.playerId !== playerId);
      this.pokerHoleCards.delete(playerId);
      const humanCount = this.poker.seats.filter((s) => !s.isBot).length;
      if (humanCount === 0) {
        this.poker = this.createInitialPoker();
      }
    } else if (stationId === 'truco') {
      this.truco.seats = this.truco.seats.filter((s) => s.playerId !== playerId);
      this.trucoHands.delete(playerId);
      const humanCount = this.truco.seats.filter((s) => !s.isBot).length;
      if (humanCount === 0) {
        this.truco = this.createInitialTruco();
      }
    }
  }

  handleAction(
    player: PlayerState,
    payload: MinigameActionPayload,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    if (player.status !== 'active') return;

    switch (payload.game) {
      case 'slots':
        this.handleSlotsAction(player, payload, settings, cb);
        break;
      case 'high_low':
        this.handleHiLoAction(player, payload, settings, cb);
        break;
      case 'blackjack':
        this.handleBlackjackAction(player, payload, settings, cb);
        break;
      case 'roulette':
        this.handleRouletteAction(player, payload, settings, cb);
        break;
      case 'horse_racing':
        this.handleHorseAction(player, payload, settings, cb);
        break;
      case 'poker':
        this.handlePokerAction(player, payload, settings, getPlayer, cb);
        break;
      case 'truco':
        this.handleTrucoAction(player, payload, settings, getPlayer, cb);
        break;
    }
  }

  // ==================== 1. SLOTS ====================
  private handleSlotsAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'slots' }>,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    if (payload.action !== 'spin') return;
    if (this.slots.phase === 'spinning') {
      cb.onNotify(player.id, 'Los rodillos ya están girando.', 'info');
      return;
    }

    const bet = EconomyManager.placeBet(player, payload.betAmount, settings);
    if (!bet.ok) {
      cb.onNotify(player.id, bet.notification ?? 'Saldo insuficiente.', 'alert');
      cb.onSfx('cancel');
      cb.onStateDirty();
      return;
    }

    const target: [SlotSymbol, SlotSymbol, SlotSymbol] = [
      randomSlotSymbol(),
      randomSlotSymbol(),
      randomSlotSymbol(),
    ];

    this.slots = {
      phase: 'spinning',
      activePlayerId: player.id,
      activePlayerName: player.name,
      betAmount: bet.amount,
      reels: this.slots.reels,
      targetReels: target,
      reelStopped: [false, false, false],
      spinStartedAt: performance.now(),
      lastPayout: 0,
      lastMessage: `${player.name} apostó $${bet.amount} — ¡Girando!`,
    };
    cb.onSfx('confirm');
    cb.onStateDirty();
  }

  // ==================== 2. HI-LO ====================
  private handleHiLoAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'high_low' }>,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    if (payload.action === 'start') {
      if (this.high_low.phase === 'playing') {
        cb.onNotify(player.id, 'Hay una mano en curso en Mayor o Menor.', 'info');
        return;
      }
      const bet = EconomyManager.placeBet(player, payload.betAmount, settings);
      if (!bet.ok) {
        cb.onNotify(player.id, bet.notification ?? 'Saldo insuficiente.', 'alert');
        cb.onSfx('cancel');
        cb.onStateDirty();
        return;
      }

      const deck = createShuffledDeck();
      const firstCard = deck.pop()!;
      this.high_low = {
        phase: 'playing',
        activePlayerId: player.id,
        activePlayerName: player.name,
        betAmount: bet.amount,
        streak: 0,
        multiplier: 1,
        currentCard: firstCard,
        previousCards: [],
        deck,
        lastOutcome: null,
        lastMessage: `¿La próxima carta será MAYOR o MENOR?`,
      };
      cb.onSfx('confirm');
      cb.onStateDirty();
      return;
    }

    if (this.high_low.phase !== 'playing' || this.high_low.activePlayerId !== player.id) {
      return;
    }

    if (payload.action === 'guess') {
      const cur = this.high_low.currentCard;
      if (!cur) return;
      if (this.high_low.deck.length === 0) {
        this.high_low.deck = createShuffledDeck();
      }
      const next = this.high_low.deck.pop()!;
      this.high_low.previousCards = [...this.high_low.previousCards.slice(-5), cur];
      this.high_low.currentCard = next;

      if (next.rank === cur.rank) {
        this.high_low.phase = 'result';
        this.high_low.lastOutcome = 'push';
        this.high_low.lastMessage = `Empate exacto — Push. Se devuelve tu apuesta de $${this.high_low.betAmount}.`;
        const outcome = EconomyManager.resolveWin(
          player,
          this.high_low.betAmount,
          this.high_low.betAmount,
          settings
        );
        cb.onEconomyOutcome(player, outcome);
        cb.onSfx('tick');
        cb.onStateDirty();
        return;
      }

      const isHigher = next.rank > cur.rank;
      const guessedRight =
        (payload.choice === 'higher' && isHigher) ||
        (payload.choice === 'lower' && !isHigher);

      if (guessedRight) {
        const nextStreak = this.high_low.streak + 1;
        const multIdx = Math.min(nextStreak, HILO_MULTIPLIERS.length - 1);
        const mult = HILO_MULTIPLIERS[multIdx];
        this.high_low.streak = nextStreak;
        this.high_low.multiplier = mult;
        this.high_low.lastOutcome = 'hit';
        const pot = Math.round(this.high_low.betAmount * mult);
        this.high_low.lastMessage = `¡Acierto x${mult}! Pozo acumulado: $${pot.toLocaleString()}.`;
        cb.onSfx('coins');
        cb.onStateDirty();
      } else {
        this.high_low.phase = 'result';
        this.high_low.lastOutcome = 'miss';
        this.high_low.lastMessage = `Fallaste — Perdiste la racha.`;
        const outcome = EconomyManager.resolveWin(player, this.high_low.betAmount, 0, settings);
        cb.onEconomyOutcome(player, outcome);
        cb.onSfx('cancel');
        cb.onStateDirty();
      }
    } else if (payload.action === 'cashout') {
      if (this.high_low.streak <= 0) {
        cb.onNotify(player.id, 'Acierta al menos una carta antes de cobrar.', 'info');
        return;
      }
      const totalPayout = Math.round(this.high_low.betAmount * this.high_low.multiplier);
      this.high_low.phase = 'result';
      this.high_low.lastOutcome = 'cashed';
      this.high_low.lastMessage = `${player.name} cobró $${totalPayout.toLocaleString()} (x${this.high_low.multiplier}).`;
      const outcome = EconomyManager.resolveWin(
        player,
        this.high_low.betAmount,
        totalPayout,
        settings
      );
      cb.onEconomyOutcome(player, outcome);
      cb.onSfx('coins');
      cb.onStateDirty();
    }
  }

  // ==================== 3. BLACKJACK ====================
  private handleBlackjackAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'blackjack' }>,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    const bj = this.blackjack;

    if (payload.action === 'new_hand') {
      if (bj.phase === 'payout') {
        this.resetBlackjackForNextHand();
        cb.onStateDirty();
      }
      return;
    }

    if (payload.action === 'bet') {
      if (bj.phase !== 'betting') return;
      let seat = bj.seats.find((s) => s.playerId === player.id);
      if (!seat && bj.seats.length < 4) {
        seat = {
          playerId: player.id,
          playerName: player.name,
          colorId: player.colorId,
          bet: 0,
          cards: [],
          status: 'waiting_bet',
          resultText: '',
          payout: 0,
        };
        bj.seats.push(seat);
      }
      if (!seat || seat.bet > 0) return;

      const bet = EconomyManager.placeBet(player, payload.amount, settings);
      if (!bet.ok) {
        cb.onNotify(player.id, bet.notification ?? 'Saldo insuficiente.', 'alert');
        cb.onSfx('cancel');
        cb.onStateDirty();
        return;
      }

      seat.bet = bet.amount;
      seat.status = 'ready';
      cb.onSfx('confirm');

      const allSeatedReady = bj.seats.length > 0 && bj.seats.every((s) => s.bet > 0);
      if (allSeatedReady) {
        this.dealBlackjackHand(cb);
      } else if (!bj.betTimerEndsAt) {
        bj.betTimerEndsAt = performance.now() + 12000;
        bj.statusMessage = 'Apuestas abiertas — Esperando al resto de la mesa…';
      }
      cb.onStateDirty();
      return;
    }

    if (bj.phase !== 'player_turns') return;
    const activeSeat = bj.seats[bj.activeSeatIndex];
    if (!activeSeat || activeSeat.playerId !== player.id || activeSeat.status !== 'playing') {
      return;
    }

    if (payload.action === 'hit') {
      if (bj.deck.length < 4) bj.deck = createShuffledDeck();
      activeSeat.cards.push(bj.deck.pop()!);
      const evalHand = evaluateBlackjackHand(activeSeat.cards);
      cb.onSfx('tick');
      if (evalHand.isBust) {
        activeSeat.status = 'busted';
        activeSeat.resultText = 'SE PASÓ';
        this.advanceBlackjackTurn(cb);
      } else if (evalHand.total === 21) {
        activeSeat.status = 'stood';
        this.advanceBlackjackTurn(cb);
      }
      cb.onStateDirty();
    } else if (payload.action === 'stand') {
      activeSeat.status = 'stood';
      cb.onSfx('confirm');
      this.advanceBlackjackTurn(cb);
      cb.onStateDirty();
    } else if (payload.action === 'double') {
      if (activeSeat.cards.length !== 2) return;
      const extraBet = EconomyManager.placeBet(player, activeSeat.bet, settings);
      if (!extraBet.ok) {
        cb.onNotify(player.id, extraBet.notification ?? 'Saldo insuficiente para doblar.', 'alert');
        cb.onSfx('cancel');
        return;
      }
      activeSeat.bet += extraBet.amount;
      if (bj.deck.length < 4) bj.deck = createShuffledDeck();
      activeSeat.cards.push(bj.deck.pop()!);
      const evalHand = evaluateBlackjackHand(activeSeat.cards);
      cb.onSfx('confirm');
      if (evalHand.isBust) {
        activeSeat.status = 'busted';
        activeSeat.resultText = 'SE PASÓ';
      } else {
        activeSeat.status = 'stood';
      }
      this.advanceBlackjackTurn(cb);
      cb.onStateDirty();
    }
  }

  private dealBlackjackHand(cb: MinigameEngineCallbacks): void {
    const bj = this.blackjack;
    bj.betTimerEndsAt = null;
    bj.payoutTimerEndsAt = null;
    bj.deck = createShuffledDeck();
    bj.dealerCards = [bj.deck.pop()!, bj.deck.pop()!];
    bj.dealerRevealed = false;

    for (const seat of bj.seats) {
      if (seat.bet > 0) {
        seat.cards = [bj.deck.pop()!, bj.deck.pop()!];
        const evalH = evaluateBlackjackHand(seat.cards);
        seat.status = evalH.isNaturalBlackjack ? 'blackjack' : 'playing';
        seat.resultText = evalH.isNaturalBlackjack ? 'BLACKJACK!' : '';
      }
    }

    bj.phase = 'player_turns';
    bj.activeSeatIndex = -1;
    this.advanceBlackjackTurn(cb);
  }

  private advanceBlackjackTurn(cb: MinigameEngineCallbacks): void {
    const bj = this.blackjack;
    let nextIdx = bj.activeSeatIndex + 1;
    while (nextIdx < bj.seats.length && bj.seats[nextIdx].status !== 'playing') {
      nextIdx++;
    }

    if (nextIdx < bj.seats.length) {
      bj.activeSeatIndex = nextIdx;
      bj.statusMessage = `Turno de ${bj.seats[nextIdx].playerName}`;
    } else {
      bj.activeSeatIndex = -1;
      bj.phase = 'dealer_turn';
      bj.dealerRevealed = true;
      bj.statusMessage = 'Turno del Crupier…';
      this.bjLastDealerStepAt = performance.now();
      cb.onSfx('tick');
    }
  }

  private resolveBlackjackPayout(
    getPlayer: (id: string) => PlayerState | undefined,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    const bj = this.blackjack;
    const dealerEval = evaluateBlackjackHand(bj.dealerCards);

    for (const seat of bj.seats) {
      if (seat.bet <= 0) continue;
      const player = getPlayer(seat.playerId);
      const seatEval = evaluateBlackjackHand(seat.cards);

      let payout = 0;
      if (seatEval.isBust) {
        seat.resultText = 'SE PASÓ';
        payout = 0;
      } else if (seatEval.isNaturalBlackjack && !dealerEval.isNaturalBlackjack) {
        seat.resultText = 'BLACKJACK 3:2';
        payout = seat.bet + Math.floor(seat.bet * 1.5);
      } else if (dealerEval.isNaturalBlackjack && !seatEval.isNaturalBlackjack) {
        seat.resultText = 'BANCA BJ';
        payout = 0;
      } else if (dealerEval.isBust || seatEval.total > dealerEval.total) {
        seat.resultText = 'GANÓ 1:1';
        payout = seat.bet * 2;
      } else if (seatEval.total === dealerEval.total) {
        seat.resultText = 'EMPATE';
        payout = seat.bet;
      } else {
        seat.resultText = 'PERDIÓ';
        payout = 0;
      }

      seat.payout = payout;
      seat.status = 'resolved';

      if (player) {
        const outcome = EconomyManager.resolveWin(player, seat.bet, payout, settings);
        cb.onEconomyOutcome(player, outcome);
      }
    }

    bj.phase = 'payout';
    bj.payoutTimerEndsAt = performance.now() + 4500;
    bj.statusMessage = dealerEval.isBust
      ? '¡El Crupier se pasó!'
      : `Crupier cierra en ${dealerEval.total}`;
    cb.onSfx('coins');
    cb.onStateDirty();
  }

  private resetBlackjackForNextHand(): void {
    const bj = this.blackjack;
    bj.phase = 'betting';
    bj.dealerCards = [];
    bj.dealerRevealed = false;
    bj.activeSeatIndex = -1;
    bj.betTimerEndsAt = null;
    bj.payoutTimerEndsAt = null;
    bj.statusMessage = 'Haz tu apuesta para la siguiente mano';
    bj.seats = bj.seats.map((s) => ({
      ...s,
      bet: 0,
      cards: [],
      status: 'waiting_bet',
      resultText: '',
      payout: 0,
    }));
  }

  // ==================== 4. ROULETTE ====================
  private handleRouletteAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'roulette' }>,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    const r = this.roulette;
    if (r.phase !== 'betting') return;

    if (payload.action === 'place_bet') {
      const bet = EconomyManager.placeBet(player, payload.amount, settings);
      if (!bet.ok) {
        cb.onNotify(player.id, bet.notification ?? 'Saldo insuficiente.', 'alert');
        cb.onSfx('cancel');
        cb.onStateDirty();
        return;
      }

      const pal = getAvatarPalette(player.colorId);
      const initials = player.name.trim().slice(0, 2).toUpperCase() || 'JG';
      r.bets.push({
        id: `rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        playerId: player.id,
        playerName: player.name,
        initials,
        colorHex: pal.swatchHex,
        kind: payload.kind,
        number: payload.number,
        amount: bet.amount,
      });

      if (!r.betTimerEndsAt) {
        r.betTimerEndsAt = performance.now() + 15000;
      }
      r.statusMessage = `${player.name} colocó $${bet.amount} en la mesa`;
      cb.onSfx('tick');
      cb.onStateDirty();
    } else if (payload.action === 'clear_bets') {
      const mine = r.bets.filter((b) => b.playerId === player.id);
      if (mine.length === 0) return;
      const refund = mine.reduce((acc, b) => acc + b.amount, 0);
      player.balance += refund;
      r.bets = r.bets.filter((b) => b.playerId !== player.id);
      r.readyPlayerIds = r.readyPlayerIds.filter((id) => id !== player.id);
      if (r.bets.length === 0) {
        r.betTimerEndsAt = null;
      }
      cb.onNotify(player.id, `Fichas retiradas (+$${refund.toLocaleString()})`, 'info');
      cb.onSfx('cancel');
      cb.onStateDirty();
    } else if (payload.action === 'ready') {
      const hasBet = r.bets.some((b) => b.playerId === player.id);
      if (!hasBet) {
        cb.onNotify(player.id, 'Coloca al menos una ficha antes de pulsar Listo.', 'info');
        return;
      }
      if (!r.readyPlayerIds.includes(player.id)) {
        r.readyPlayerIds.push(player.id);
      }
      cb.onSfx('confirm');

      const occupants = GameRegistry.getOccupants('roulette');
      const bettors = Array.from(new Set(r.bets.map((b) => b.playerId)));
      const checkList = occupants.length > 0 ? occupants : bettors;
      const allReady = checkList.every((id) => r.readyPlayerIds.includes(id));

      if (allReady && r.bets.length > 0) {
        this.startRouletteSpin(cb);
      } else {
        cb.onStateDirty();
      }
    }
  }

  private startRouletteSpin(cb: MinigameEngineCallbacks): void {
    const r = this.roulette;
    const winningNumber =
      EUROPEAN_WHEEL_ORDER[Math.floor(Math.random() * EUROPEAN_WHEEL_ORDER.length)];
    r.phase = 'spinning';
    r.betTimerEndsAt = null;
    r.spinStartedAt = performance.now();
    r.winningNumber = winningNumber;
    r.statusMessage = '¡No va más! Girando la ruleta europea…';
    cb.onSfx('confirm');
    cb.onStateDirty();
  }

  private finishRouletteSpin(
    getPlayer: (id: string) => PlayerState | undefined,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    const r = this.roulette;
    const winNum = r.winningNumber ?? 0;

    const perPlayer = new Map<string, { betSum: number; winSum: number }>();
    for (const bet of r.bets) {
      const entry = perPlayer.get(bet.playerId) ?? { betSum: 0, winSum: 0 };
      entry.betSum += bet.amount;
      entry.winSum += evaluateRouletteBet(bet, winNum);
      perPlayer.set(bet.playerId, entry);
    }

    for (const [pid, totals] of perPlayer.entries()) {
      const player = getPlayer(pid);
      if (player) {
        const outcome = EconomyManager.resolveWin(player, totals.betSum, totals.winSum, settings);
        cb.onEconomyOutcome(player, outcome);
      }
    }

    const colorLabel =
      winNum === 0 ? 'Verde' : ROULETTE_RED_NUMBERS.has(winNum) ? 'Rojo' : 'Negro';
    r.history = [winNum, ...r.history.slice(0, 7)];
    r.phase = 'result';
    r.spinStartedAt = performance.now();
    r.statusMessage = `Salió el ${winNum} (${colorLabel})`;
    cb.onSfx('coins');
    cb.onStateDirty();
  }

  // ==================== 5. HORSE RACING ====================
  private handleHorseAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'horse_racing' }>,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    const hr = this.horse_racing;
    if (hr.phase !== 'betting') return;

    if (payload.action === 'place_bet') {
      if (hr.bets.some((b) => b.playerId === player.id)) {
        cb.onNotify(player.id, 'Ya elegiste tu caballo para esta carrera.', 'info');
        return;
      }
      const horse = RACING_HORSES.find((h) => h.id === payload.horseId);
      if (!horse) return;

      const bet = EconomyManager.placeBet(player, payload.amount, settings);
      if (!bet.ok) {
        cb.onNotify(player.id, bet.notification ?? 'Saldo insuficiente.', 'alert');
        cb.onSfx('cancel');
        cb.onStateDirty();
        return;
      }

      const pal = getAvatarPalette(player.colorId);
      hr.bets.push({
        playerId: player.id,
        playerName: player.name,
        colorHex: pal.swatchHex,
        horseId: horse.id,
        amount: bet.amount,
      });

      if (!hr.readyPlayerIds.includes(player.id)) {
        hr.readyPlayerIds.push(player.id);
      }

      if (!hr.betTimerEndsAt) {
        hr.betTimerEndsAt = performance.now() + 15000;
      }
      hr.statusMessage = `${player.name} apostó $${bet.amount} a ${horse.name}`;
      cb.onSfx('confirm');

      const occupants = GameRegistry.getOccupants('horse_racing');
      const allReady =
        occupants.length > 0 && occupants.every((id) => hr.readyPlayerIds.includes(id));

      if (allReady) {
        this.startHorseRace(cb);
      } else {
        cb.onStateDirty();
      }
    } else if (payload.action === 'ready') {
      if (!hr.readyPlayerIds.includes(player.id)) {
        hr.readyPlayerIds.push(player.id);
      }
      const occupants = GameRegistry.getOccupants('horse_racing');
      const allReady =
        occupants.length > 0 && occupants.every((id) => hr.readyPlayerIds.includes(id));
      if (allReady && hr.bets.length > 0) {
        this.startHorseRace(cb);
      }
    }
  }

  private startHorseRace(cb: MinigameEngineCallbacks): void {
    const hr = this.horse_racing;
    hr.phase = 'racing';
    hr.betTimerEndsAt = null;
    hr.progress = [0, 0, 0, 0, 0];
    hr.speeds = [14, 13, 12, 11, 10];
    hr.winnerHorseId = null;
    hr.statusMessage = '¡Largaron! ¡Comienza la carrera!';
    this.horseLastSurgeAt = performance.now();
    cb.onSfx('confirm');
    cb.onStateDirty();
  }

  // ==================== 6. POKER (TEXAS HOLD'EM) ====================
  private handlePokerAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'poker' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;

    if (payload.action === 'set_blinds' && pk.phase === 'waiting') {
      pk.smallBlind = Math.max(5, payload.smallBlind);
      pk.bigBlind = pk.smallBlind * 2;
      pk.minRaise = pk.bigBlind;
      cb.onSfx('tick');
      cb.onStateDirty();
      return;
    }

    if (payload.action === 'add_bot' && pk.phase === 'waiting') {
      const botCount = pk.seats.filter((s) => s.isBot).length;
      if (botCount >= 3 || pk.seats.length >= 6) return;
      const profile = BOT_PROFILES[botCount % BOT_PROFILES.length];
      pk.seats.push({
        playerId: `bot_poker_${botCount + 1}`,
        playerName: profile.name,
        colorId: profile.colorId,
        isBot: true,
        botChips: 2000,
        revealedCards: [],
        hasCards: false,
        roundBet: 0,
        totalContribution: 0,
        folded: false,
        allIn: false,
        actedThisRound: false,
        lastAction: 'Bot listo',
        handLabel: '',
        isWinner: false,
        wonAmount: 0,
      });
      cb.onSfx('confirm');
      cb.onStateDirty();
      return;
    }

    if (payload.action === 'remove_bots' && pk.phase === 'waiting') {
      pk.seats = pk.seats.filter((s) => !s.isBot);
      cb.onSfx('cancel');
      cb.onStateDirty();
      return;
    }

    if (payload.action === 'start_hand' && pk.phase === 'waiting') {
      this.startPokerHand(settings, getPlayer, cb);
      return;
    }

    // In-hand actions
    if (pk.phase === 'waiting' || pk.phase === 'showdown') return;
    const activeSeat = pk.seats[pk.activeTurnIndex];
    if (!activeSeat || activeSeat.playerId !== player.id) return;

    this.applyPokerSeatMove(activeSeat, payload, settings, getPlayer, cb);
  }

  private deductPokerChips(
    seat: PokerSeat,
    amount: number,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined
  ): number {
    if (amount <= 0) return 0;
    if (seat.isBot) {
      const paid = Math.min(seat.botChips, amount);
      seat.botChips -= paid;
      if (seat.botChips === 0) seat.allIn = true;
      seat.roundBet += paid;
      seat.totalContribution += paid;
      return paid;
    }
    const p = getPlayer(seat.playerId);
    if (!p) return 0;
    const paid = Math.min(p.balance, amount);
    if (paid <= 0) {
      seat.allIn = true;
      return 0;
    }
    const res = EconomyManager.placeBet(p, paid, settings);
    if (!res.ok) return 0;
    if (p.balance === 0) seat.allIn = true;
    seat.roundBet += res.amount;
    seat.totalContribution += res.amount;
    return res.amount;
  }

  private startPokerHand(
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;
    if (pk.seats.length < 2) {
      cb.onNotify(undefined, 'Se necesitan al menos 2 jugadores (o Bots) para repartir.', 'info');
      return;
    }

    this.pokerDeck = createShuffledDeck();
    this.pokerHoleCards.clear();
    pk.dealerIndex = (pk.dealerIndex + 1) % pk.seats.length;
    pk.communityCards = [];
    pk.pot = 0;
    pk.currentBet = pk.bigBlind;
    pk.minRaise = pk.bigBlind;
    pk.phase = 'preflop';
    pk.nextHandAt = null;

    for (const s of pk.seats) {
      if (s.isBot && s.botChips < pk.bigBlind) {
        s.botChips = 2000;
      }
      s.revealedCards = [];
      s.roundBet = 0;
      s.totalContribution = 0;
      s.folded = false;
      s.allIn = false;
      s.actedThisRound = false;
      s.lastAction = '';
      s.handLabel = '';
      s.isWinner = false;
      s.wonAmount = 0;

      const hole: PlayingCard[] = [this.pokerDeck.pop()!, this.pokerDeck.pop()!];
      this.pokerHoleCards.set(s.playerId, hole);
      s.hasCards = true;

      if (!s.isBot) {
        cb.onSendPrivateHand({
          playerId: s.playerId,
          stationId: 'poker',
          pokerCards: [...hole],
        });
      }
    }

    // Post Small Blind & Big Blind
    const n = pk.seats.length;
    const sbIdx = n === 2 ? pk.dealerIndex : (pk.dealerIndex + 1) % n;
    const bbIdx = (sbIdx + 1) % n;

    const sbSeat = pk.seats[sbIdx];
    const bbSeat = pk.seats[bbIdx];
    const sbPaid = this.deductPokerChips(sbSeat, pk.smallBlind, settings, getPlayer);
    sbSeat.lastAction = `SB $${sbPaid}`;
    const bbPaid = this.deductPokerChips(bbSeat, pk.bigBlind, settings, getPlayer);
    bbSeat.lastAction = `BB $${bbPaid}`;
    pk.pot = sbPaid + bbPaid;
    pk.currentBet = Math.max(sbPaid, bbPaid);

    pk.activeTurnIndex = (bbIdx + 1) % n;
    this.schedulePokerTurn(cb);
  }

  private schedulePokerTurn(cb: MinigameEngineCallbacks): void {
    const pk = this.poker;
    const activeSeat = pk.seats[pk.activeTurnIndex];
    if (!activeSeat) return;

    pk.turnEndsAt = performance.now() + 20000;
    pk.statusMessage = `Turno de ${activeSeat.playerName}`;
    if (activeSeat.isBot) {
      this.pokerBotThinkAt = performance.now() + 850;
    }
    cb.onStateDirty();
  }

  private applyPokerSeatMove(
    seat: PokerSeat,
    payload: Extract<MinigameActionPayload, { game: 'poker' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;
    const toCall = Math.max(0, pk.currentBet - seat.roundBet);

    if (payload.action === 'fold') {
      seat.folded = true;
      seat.actedThisRound = true;
      seat.lastAction = 'Fold';
      cb.onSfx('cancel');
    } else if (payload.action === 'check_call') {
      if (toCall === 0) {
        seat.actedThisRound = true;
        seat.lastAction = 'Check';
        cb.onSfx('tick');
      } else {
        const paid = this.deductPokerChips(seat, toCall, settings, getPlayer);
        pk.pot += paid;
        seat.actedThisRound = true;
        seat.lastAction = seat.allIn ? `All-In $${paid}` : `Call $${paid}`;
        cb.onSfx('confirm');
      }
    } else if (payload.action === 'raise') {
      const targetBet = Math.max(pk.currentBet + pk.minRaise, payload.amount);
      const needed = Math.max(0, targetBet - seat.roundBet);
      const paid = this.deductPokerChips(seat, needed, settings, getPlayer);
      pk.pot += paid;
      if (seat.roundBet > pk.currentBet) {
        pk.minRaise = Math.max(pk.minRaise, seat.roundBet - pk.currentBet);
        pk.currentBet = seat.roundBet;
        for (const other of pk.seats) {
          if (other.playerId !== seat.playerId && !other.folded && !other.allIn) {
            other.actedThisRound = false;
          }
        }
      }
      seat.actedThisRound = true;
      seat.lastAction = seat.allIn ? `All-In $${seat.roundBet}` : `Raise $${seat.roundBet}`;
      cb.onSfx('coins');
    } else if (payload.action === 'all_in') {
      const available = seat.isBot
        ? seat.botChips
        : (getPlayer(seat.playerId)?.balance ?? 0);
      const paid = this.deductPokerChips(seat, available, settings, getPlayer);
      pk.pot += paid;
      if (seat.roundBet > pk.currentBet) {
        pk.minRaise = Math.max(pk.minRaise, seat.roundBet - pk.currentBet);
        pk.currentBet = seat.roundBet;
        for (const other of pk.seats) {
          if (other.playerId !== seat.playerId && !other.folded && !other.allIn) {
            other.actedThisRound = false;
          }
        }
      }
      seat.allIn = true;
      seat.actedThisRound = true;
      seat.lastAction = `All-In $${seat.roundBet}`;
      cb.onSfx('coins');
    }

    this.advancePokerFlow(settings, getPlayer, cb);
  }

  private advancePokerFlow(
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;
    const alive = pk.seats.filter((s) => !s.folded);

    // Win by everyone else folding
    if (alive.length === 1) {
      this.finishPokerHand([alive[0]], 'Por retiro', settings, getPlayer, cb);
      return;
    }

    const canAct = alive.filter((s) => !s.allIn);
    const roundDone =
      canAct.length === 0 ||
      (canAct.every((s) => s.actedThisRound && s.roundBet === pk.currentBet) &&
        !(canAct.length === 1 && canAct[0].roundBet < pk.currentBet));

    if (!roundDone) {
      const n = pk.seats.length;
      let next = (pk.activeTurnIndex + 1) % n;
      for (let i = 0; i < n; i++) {
        const s = pk.seats[next];
        if (!s.folded && !s.allIn && (!s.actedThisRound || s.roundBet < pk.currentBet)) {
          break;
        }
        next = (next + 1) % n;
      }
      pk.activeTurnIndex = next;
      this.schedulePokerTurn(cb);
      return;
    }

    // Advance street
    for (const s of pk.seats) {
      s.roundBet = 0;
      s.actedThisRound = false;
    }
    pk.currentBet = 0;
    pk.minRaise = pk.bigBlind;

    if (pk.phase === 'preflop') {
      pk.communityCards.push(this.pokerDeck.pop()!, this.pokerDeck.pop()!, this.pokerDeck.pop()!);
      pk.phase = 'flop';
    } else if (pk.phase === 'flop') {
      pk.communityCards.push(this.pokerDeck.pop()!);
      pk.phase = 'turn';
    } else if (pk.phase === 'turn') {
      pk.communityCards.push(this.pokerDeck.pop()!);
      pk.phase = 'river';
    } else if (pk.phase === 'river') {
      this.resolvePokerShowdown(settings, getPlayer, cb);
      return;
    }

    // If <= 1 player can actually bet, run out remaining streets straight to showdown
    if (canAct.length <= 1) {
      while (pk.communityCards.length < 5) {
        pk.communityCards.push(this.pokerDeck.pop()!);
      }
      this.resolvePokerShowdown(settings, getPlayer, cb);
      return;
    }

    // First active seat after dealer acts first post-flop
    const n = pk.seats.length;
    let first = (pk.dealerIndex + 1) % n;
    for (let i = 0; i < n; i++) {
      if (!pk.seats[first].folded && !pk.seats[first].allIn) break;
      first = (first + 1) % n;
    }
    pk.activeTurnIndex = first;
    cb.onSfx('tick');
    this.schedulePokerTurn(cb);
  }

  private resolvePokerShowdown(
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;
    const contenders = pk.seats.filter((s) => !s.folded);

    let bestEval = evaluateBestPokerHand([
      ...(this.pokerHoleCards.get(contenders[0].playerId) ?? []),
      ...pk.communityCards,
    ]);
    let winners: PokerSeat[] = [contenders[0]];
    contenders[0].handLabel = bestEval.label;

    for (let i = 1; i < contenders.length; i++) {
      const seat = contenders[i];
      const ev = evaluateBestPokerHand([
        ...(this.pokerHoleCards.get(seat.playerId) ?? []),
        ...pk.communityCards,
      ]);
      seat.handLabel = ev.label;
      const cmp = comparePokerEval(ev, bestEval);
      if (cmp > 0) {
        bestEval = ev;
        winners = [seat];
      } else if (cmp === 0) {
        winners.push(seat);
      }
    }

    this.finishPokerHand(winners, bestEval.label, settings, getPlayer, cb);
  }

  private finishPokerHand(
    winners: PokerSeat[],
    winReason: string,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;
    pk.phase = 'showdown';
    pk.turnEndsAt = null;
    pk.activeTurnIndex = -1;
    pk.nextHandAt = performance.now() + 5500;

    const share = Math.floor(pk.pot / winners.length);
    const winnerIds = new Set(winners.map((w) => w.playerId));

    for (const seat of pk.seats) {
      const wonAmt = winnerIds.has(seat.playerId) ? share : 0;
      seat.isWinner = wonAmt > 0;
      seat.wonAmount = wonAmt;

      if (seat.isBot) {
        seat.botChips += wonAmt;
      } else if (seat.totalContribution > 0 || wonAmt > 0) {
        const player = getPlayer(seat.playerId);
        if (player) {
          const outcome = EconomyManager.resolveWin(
            player,
            seat.totalContribution,
            wonAmt,
            settings
          );
          cb.onEconomyOutcome(player, outcome);
        }
      }
    }

    const names = winners.map((w) => w.playerName).join(' & ');
    pk.statusMessage = `¡${names} gana $${pk.pot.toLocaleString()} (${winReason})!`;
    cb.onSfx('coins');
    cb.onStateDirty();
  }

  // ==================== 7. TRUCO ARGENTINO ====================
  private handleTrucoAction(
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'truco' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const tr = this.truco;

    if (payload.action === 'configure' && tr.phase === 'lobby') {
      tr.mode = payload.mode;
      tr.targetPoints = payload.targetPoints;
      tr.entryAnte = payload.entryAnte;
      const maxSeats = tr.mode === '1v1' ? 2 : 4;
      tr.seats = tr.seats.slice(0, maxSeats).map((s, idx) => ({
        ...s,
        team: idx % 2 === 0 ? 'A' : 'B',
      }));
      cb.onSfx('tick');
      cb.onStateDirty();
      return;
    }

    if (payload.action === 'add_bot' && tr.phase === 'lobby') {
      const maxSeats = tr.mode === '1v1' ? 2 : 4;
      if (tr.seats.length >= maxSeats) return;
      const botCount = tr.seats.filter((s) => s.isBot).length;
      const profile = BOT_PROFILES[botCount % BOT_PROFILES.length];
      const team: TrucoTeam = tr.seats.length % 2 === 0 ? 'A' : 'B';
      tr.seats.push({
        playerId: `bot_truco_${botCount + 1}`,
        playerName: profile.name,
        colorId: profile.colorId,
        team,
        isBot: true,
        hasPaidAnte: true,
        cardCount: 0,
        speechBubble: null,
        speechExpiresAt: 0,
      });
      cb.onSfx('confirm');
      cb.onStateDirty();
      return;
    }

    if (payload.action === 'remove_bots' && tr.phase === 'lobby') {
      tr.seats = tr.seats
        .filter((s) => !s.isBot)
        .map((s, idx) => ({ ...s, team: idx % 2 === 0 ? 'A' : 'B' }));
      cb.onSfx('cancel');
      cb.onStateDirty();
      return;
    }

    if (payload.action === 'start_match' && (tr.phase === 'lobby' || tr.phase === 'match_over')) {
      this.startTrucoMatch(settings, getPlayer, cb);
      return;
    }

    if (tr.phase !== 'playing') return;
    const seatIdx = tr.seats.findIndex((s) => s.playerId === player.id);
    if (seatIdx < 0) return;
    const seat = tr.seats[seatIdx];

    this.applyTrucoSeatAction(seatIdx, seat, payload, settings, getPlayer, cb);
  }

  private setTrucoSpeech(seat: { speechBubble: string | null; speechExpiresAt: number }, text: string): void {
    seat.speechBubble = text;
    seat.speechExpiresAt = performance.now() + 2600;
  }

  private startTrucoMatch(
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const tr = this.truco;
    const requiredSeats = tr.mode === '1v1' ? 2 : 4;

    if (tr.seats.length < requiredSeats) {
      cb.onNotify(
        undefined,
        `Faltan jugadores para ${tr.mode} (${tr.seats.length}/${requiredSeats}). Agrega Bots o espera más jugadores.`,
        'info'
      );
      return;
    }

    // Collect ante from human players
    const paidHumans: PlayerState[] = [];
    for (const s of tr.seats) {
      if (!s.isBot) {
        const p = getPlayer(s.playerId);
        if (!p || p.balance < tr.entryAnte) {
          // Rollback previously charged humans
          for (const prev of paidHumans) {
            prev.balance += tr.entryAnte;
          }
          cb.onNotify(
            p?.id,
            `${s.playerName} no tiene saldo suficiente ($${tr.entryAnte}) para la entrada.`,
            'alert'
          );
          return;
        }
        EconomyManager.placeBet(p, tr.entryAnte, settings);
        paidHumans.push(p);
        s.hasPaidAnte = true;
      }
    }

    tr.pot = tr.entryAnte * requiredSeats;
    tr.teamAScore = 0;
    tr.teamBScore = 0;
    tr.manoSeatIndex = 0;
    tr.winnerTeam = null;
    this.dealTrucoHand(cb);
  }

  private dealTrucoHand(cb: MinigameEngineCallbacks): void {
    const tr = this.truco;
    const deck = createSpanishDeck();
    this.trucoHands.clear();

    tr.phase = 'playing';
    tr.currentRound = 0;
    tr.roundsPlayed = [[], [], []];
    tr.roundWinners = [null, null, null];
    tr.trucoLevel = 1;
    tr.trucoOwnerTeam = null;
    tr.envidoResolved = false;
    tr.pendingCall = null;
    tr.nextHandAt = null;
    tr.turnSeatIndex = tr.manoSeatIndex;

    for (const s of tr.seats) {
      const hand: SpanishCard[] = [deck.pop()!, deck.pop()!, deck.pop()!];
      this.trucoHands.set(s.playerId, hand);
      s.cardCount = 3;
      if (!s.isBot) {
        cb.onSendPrivateHand({
          playerId: s.playerId,
          stationId: 'truco',
          trucoCards: [...hand],
          envidoScore: calculateEnvidoScore(hand),
        });
      }
    }

    const manoSeat = tr.seats[tr.manoSeatIndex];
    tr.statusMessage = `Nueva mano — Es Mano: ${manoSeat.playerName} (Equipo ${manoSeat.team})`;
    cb.onSfx('confirm');
    if (manoSeat.isBot) {
      this.trucoBotThinkAt = performance.now() + 900;
    }
    cb.onStateDirty();
  }

  private applyTrucoSeatAction(
    seatIdx: number,
    seat: TrucoGameState['seats'][number],
    payload: Extract<MinigameActionPayload, { game: 'truco' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const tr = this.truco;

    if (payload.action === 'respond_call') {
      const pending = tr.pendingCall;
      if (!pending || pending.targetTeam !== seat.team) return;

      if (pending.kind === 'envido') {
        const stakes = calculateEnvidoStakes(
          pending.envidoChain ?? ['envido'],
          tr.targetPoints,
          tr.teamAScore,
          tr.teamBScore
        );

        if (payload.accept) {
          // Compare best Envido score on Team A vs Team B; Mano team wins ties!
          let bestA = -1;
          let bestB = -1;
          for (const s of tr.seats) {
            const score = calculateEnvidoScore(this.trucoHands.get(s.playerId) ?? []);
            if (s.team === 'A') bestA = Math.max(bestA, score);
            else bestB = Math.max(bestB, score);
          }
          const manoTeam = tr.seats[tr.manoSeatIndex].team;
          const envidoWinner: TrucoTeam =
            bestA > bestB ? 'A' : bestB > bestA ? 'B' : manoTeam;

          this.setTrucoSpeech(seat, `¡QUIERO! (${seat.team === 'A' ? bestA : bestB})`);
          tr.envidoResolved = true;
          tr.pendingCall = null;

          if (envidoWinner === 'A') tr.teamAScore += stakes.acceptedPoints;
          else tr.teamBScore += stakes.acceptedPoints;

          tr.statusMessage = `Envido: Eq. A (${bestA}) vs Eq. B (${bestB}) — +${stakes.acceptedPoints} pts para Equipo ${envidoWinner}`;
          cb.onSfx('coins');
        } else {
          this.setTrucoSpeech(seat, 'No quiero');
          tr.envidoResolved = true;
          tr.pendingCall = null;
          if (pending.callerTeam === 'A') tr.teamAScore += stakes.declinedPoints;
          else tr.teamBScore += stakes.declinedPoints;
          tr.statusMessage = `Envido no querido — +${stakes.declinedPoints} pt para Equipo ${pending.callerTeam}`;
          cb.onSfx('cancel');
        }

        if (this.checkTrucoMatchOver(settings, getPlayer, cb)) return;
        this.scheduleTrucoBotIfNeeded();
        cb.onStateDirty();
        return;
      }

      if (pending.kind === 'truco') {
        const targetLvl = pending.trucoTargetLevel ?? 2;
        if (payload.accept) {
          this.setTrucoSpeech(seat, '¡QUIERO!');
          tr.trucoLevel = targetLvl;
          tr.trucoOwnerTeam = seat.team;
          tr.pendingCall = null;
          tr.statusMessage = `¡Truco aceptado! Vale ${tr.trucoLevel} puntos`;
          cb.onSfx('confirm');
          this.scheduleTrucoBotIfNeeded();
          cb.onStateDirty();
        } else {
          this.setTrucoSpeech(seat, 'No quiero');
          const ptsAwarded = (targetLvl - 1) as 1 | 2 | 3;
          tr.pendingCall = null;
          this.finishTrucoHand(pending.callerTeam, ptsAwarded, 'Por no querer el canto', settings, getPlayer, cb);
        }
        return;
      }
    }

    if (payload.action === 'call_envido') {
      if (tr.currentRound !== 0 || tr.envidoResolved || tr.trucoLevel > 1) return;

      if (tr.pendingCall === null) {
        if (tr.turnSeatIndex !== seatIdx) return;
        this.setTrucoSpeech(seat, formatTrucoCallLabel(payload.kind));
        tr.pendingCall = {
          kind: 'envido',
          callerId: seat.playerId,
          callerTeam: seat.team,
          targetTeam: seat.team === 'A' ? 'B' : 'A',
          envidoChain: [payload.kind],
        };
        tr.statusMessage = `${seat.playerName} cantó ${formatTrucoCallLabel(payload.kind)}`;
        cb.onSfx('confirm');
        this.scheduleTrucoBotIfNeeded();
        cb.onStateDirty();
        return;
      }

      // Raising an ongoing Envido chain by targetTeam
      if (tr.pendingCall.kind === 'envido' && tr.pendingCall.targetTeam === seat.team) {
        const nextChain = [...(tr.pendingCall.envidoChain ?? []), payload.kind];
        this.setTrucoSpeech(seat, formatTrucoCallLabel(payload.kind));
        tr.pendingCall = {
          kind: 'envido',
          callerId: seat.playerId,
          callerTeam: seat.team,
          targetTeam: seat.team === 'A' ? 'B' : 'A',
          envidoChain: nextChain,
        };
        tr.statusMessage = `${seat.playerName} subió a ${formatTrucoCallLabel(payload.kind)}`;
        cb.onSfx('confirm');
        this.scheduleTrucoBotIfNeeded();
        cb.onStateDirty();
      }
      return;
    }

    if (payload.action === 'call_truco') {
      const targetLevel: 2 | 3 | 4 =
        payload.kind === 'truco' ? 2 : payload.kind === 'retruco' ? 3 : 4;

      if (tr.pendingCall === null) {
        if (tr.turnSeatIndex !== seatIdx) return;
        if (targetLevel !== tr.trucoLevel + 1) return;
        if (tr.trucoLevel >= 2 && tr.trucoOwnerTeam !== seat.team) return;

        this.setTrucoSpeech(seat, formatTrucoCallLabel(payload.kind));
        tr.pendingCall = {
          kind: 'truco',
          callerId: seat.playerId,
          callerTeam: seat.team,
          targetTeam: seat.team === 'A' ? 'B' : 'A',
          trucoTargetLevel: targetLevel,
        };
        tr.statusMessage = `${seat.playerName} cantó ${formatTrucoCallLabel(payload.kind)}`;
        cb.onSfx('confirm');
        this.scheduleTrucoBotIfNeeded();
        cb.onStateDirty();
        return;
      }

      // Direct counter-raise to a pending Truco call
      if (
        tr.pendingCall.kind === 'truco' &&
        tr.pendingCall.targetTeam === seat.team &&
        targetLevel === (tr.pendingCall.trucoTargetLevel ?? 2) + 1
      ) {
        // Accepting previous level implicitly transfers owner before raising!
        tr.trucoLevel = tr.pendingCall.trucoTargetLevel ?? 2;
        tr.trucoOwnerTeam = seat.team;
        this.setTrucoSpeech(seat, formatTrucoCallLabel(payload.kind));
        tr.pendingCall = {
          kind: 'truco',
          callerId: seat.playerId,
          callerTeam: seat.team,
          targetTeam: seat.team === 'A' ? 'B' : 'A',
          trucoTargetLevel: targetLevel,
        };
        tr.statusMessage = `${seat.playerName} retrucó con ${formatTrucoCallLabel(payload.kind)}`;
        cb.onSfx('confirm');
        this.scheduleTrucoBotIfNeeded();
        cb.onStateDirty();
      }
      return;
    }

    if (payload.action === 'fold') {
      if (tr.turnSeatIndex !== seatIdx || tr.pendingCall !== null) return;
      this.setTrucoSpeech(seat, '¡ME VOY AL MAZO!');
      const oppTeam: TrucoTeam = seat.team === 'A' ? 'B' : 'A';
      const pts =
        tr.currentRound === 0 && !tr.envidoResolved && tr.trucoLevel === 1
          ? 2
          : tr.trucoLevel;
      this.finishTrucoHand(oppTeam, pts, `${seat.playerName} se fue al mazo`, settings, getPlayer, cb);
      return;
    }

    if (payload.action === 'play_card') {
      if (tr.pendingCall !== null || tr.turnSeatIndex !== seatIdx) return;
      const hand = this.trucoHands.get(seat.playerId);
      if (!hand || payload.cardIndex < 0 || payload.cardIndex >= hand.length) return;

      const [played] = hand.splice(payload.cardIndex, 1);
      seat.cardCount = hand.length;

      if (!seat.isBot) {
        cb.onSendPrivateHand({
          playerId: seat.playerId,
          stationId: 'truco',
          trucoCards: [...hand],
          envidoScore: calculateEnvidoScore(hand),
        });
      }

      const rIdx = tr.currentRound;
      tr.roundsPlayed[rIdx].push({
        playerId: seat.playerId,
        playerName: seat.playerName,
        team: seat.team,
        card: played,
      });
      cb.onSfx('tick');

      if (tr.roundsPlayed[rIdx].length < tr.seats.length) {
        tr.turnSeatIndex = (tr.turnSeatIndex + 1) % tr.seats.length;
        this.scheduleTrucoBotIfNeeded();
        cb.onStateDirty();
        return;
      }

      // All seats played in current round -> evaluate round winner
      let bestA = -1;
      let bestB = -1;
      let roundTopPlayerId: string | null = null;
      let roundTopPower = -1;

      for (const pc of tr.roundsPlayed[rIdx]) {
        const pw = getTrucoPower(pc.card);
        if (pc.team === 'A') bestA = Math.max(bestA, pw);
        else bestB = Math.max(bestB, pw);
        if (pw > roundTopPower) {
          roundTopPower = pw;
          roundTopPlayerId = pc.playerId;
        }
      }

      const roundWinner: TrucoTeam | 'tie' =
        bestA > bestB ? 'A' : bestB > bestA ? 'B' : 'tie';
      tr.roundWinners[rIdx] = roundWinner;

      const manoTeam = tr.seats[tr.manoSeatIndex].team;
      const handWinner = resolveTrucoHandWinner(tr.roundWinners, manoTeam);

      if (handWinner) {
        this.finishTrucoHand(
          handWinner,
          tr.trucoLevel,
          `Equipo ${handWinner} ganó la mano`,
          settings,
          getPlayer,
          cb
        );
        return;
      }

      // Continue to next round (Winner of previous round leads; on tie, Mano leads)
      tr.currentRound = (rIdx + 1) as 0 | 1 | 2;
      if (roundWinner === 'tie' || !roundTopPlayerId) {
        tr.turnSeatIndex = tr.manoSeatIndex;
      } else {
        const leadIdx = tr.seats.findIndex((s) => s.playerId === roundTopPlayerId);
        tr.turnSeatIndex = leadIdx >= 0 ? leadIdx : tr.manoSeatIndex;
      }
      tr.statusMessage = `${rIdx + 1}ª mano: ${roundWinner === 'tie' ? 'Parda' : `Equipo ${roundWinner}`}`;
      this.scheduleTrucoBotIfNeeded();
      cb.onStateDirty();
    }
  }

  private scheduleTrucoBotIfNeeded(): void {
    const tr = this.truco;
    if (tr.pendingCall) {
      const targetBot = tr.seats.find(
        (s) => s.team === tr.pendingCall?.targetTeam && s.isBot
      );
      if (targetBot) {
        this.trucoBotThinkAt = performance.now() + 900;
      }
      return;
    }
    const turnSeat = tr.seats[tr.turnSeatIndex];
    if (turnSeat?.isBot) {
      this.trucoBotThinkAt = performance.now() + 900;
    }
  }

  private finishTrucoHand(
    winningTeam: TrucoTeam,
    points: number,
    reason: string,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const tr = this.truco;
    if (winningTeam === 'A') tr.teamAScore += points;
    else tr.teamBScore += points;

    if (this.checkTrucoMatchOver(settings, getPlayer, cb)) return;

    tr.phase = 'hand_result';
    tr.manoSeatIndex = (tr.manoSeatIndex + 1) % tr.seats.length;
    tr.nextHandAt = performance.now() + 3400;
    tr.statusMessage = `${reason} — +${points} pts para Equipo ${winningTeam}`;
    cb.onSfx('coins');
    cb.onStateDirty();
  }

  private checkTrucoMatchOver(
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): boolean {
    const tr = this.truco;
    let winner: TrucoTeam | null = null;
    if (tr.teamAScore >= tr.targetPoints) winner = 'A';
    else if (tr.teamBScore >= tr.targetPoints) winner = 'B';

    if (!winner) return false;

    tr.phase = 'match_over';
    tr.winnerTeam = winner;
    tr.pendingCall = null;
    tr.nextHandAt = null;
    tr.statusMessage = `¡EQUIPO ${winner} GANA EL PARTIDO (${tr.teamAScore} a ${tr.teamBScore})!`;

    const humanWinners = tr.seats.filter((s) => s.team === winner && !s.isBot);
    const humanLosers = tr.seats.filter((s) => s.team !== winner && !s.isBot);

    const share = humanWinners.length > 0 ? Math.floor(tr.pot / humanWinners.length) : 0;

    for (const s of humanWinners) {
      const p = getPlayer(s.playerId);
      if (p) {
        const outcome = EconomyManager.resolveWin(p, tr.entryAnte, share, settings);
        cb.onEconomyOutcome(p, outcome);
      }
    }
    for (const s of humanLosers) {
      const p = getPlayer(s.playerId);
      if (p) {
        const outcome = EconomyManager.resolveWin(p, tr.entryAnte, 0, settings);
        cb.onEconomyOutcome(p, outcome);
      }
    }

    cb.onSfx('coins');
    cb.onStateDirty();
    return true;
  }

  // ==================== BOT AI DECISION HELPERS ====================
  private runPokerBotTurn(
    seat: PokerSeat,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const pk = this.poker;
    const toCall = Math.max(0, pk.currentBet - seat.roundBet);
    const hole = this.pokerHoleCards.get(seat.playerId) ?? [];
    const evalNow = evaluateBestPokerHand([...hole, ...pk.communityCards]);
    const highHole = Math.max(...hole.map((c) => (c.rank === 1 ? 14 : c.rank)), 0);

    const roll = Math.random();
    if (toCall === 0) {
      if ((evalNow.category >= 1 || highHole >= 12) && roll < 0.35 && seat.botChips >= pk.bigBlind) {
        this.applyPokerSeatMove(
          seat,
          { game: 'poker', action: 'raise', amount: pk.currentBet + pk.bigBlind },
          settings,
          getPlayer,
          cb
        );
      } else {
        this.applyPokerSeatMove(seat, { game: 'poker', action: 'check_call' }, settings, getPlayer, cb);
      }
    } else {
      const strongHand = evalNow.category >= 1 || highHole >= 11 || (hole[0]?.rank === hole[1]?.rank);
      if (toCall > seat.botChips * 0.45 && !strongHand && roll < 0.75) {
        this.applyPokerSeatMove(seat, { game: 'poker', action: 'fold' }, settings, getPlayer, cb);
      } else if (strongHand && roll < 0.25 && seat.botChips > toCall + pk.bigBlind) {
        this.applyPokerSeatMove(
          seat,
          { game: 'poker', action: 'raise', amount: pk.currentBet + pk.bigBlind },
          settings,
          getPlayer,
          cb
        );
      } else {
        this.applyPokerSeatMove(seat, { game: 'poker', action: 'check_call' }, settings, getPlayer, cb);
      }
    }
  }

  private runTrucoBotTurn(
    nowMs: number,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: MinigameEngineCallbacks
  ): void {
    const tr = this.truco;

    if (tr.pendingCall) {
      const targetIdx = tr.seats.findIndex(
        (s) => s.team === tr.pendingCall?.targetTeam && s.isBot
      );
      if (targetIdx < 0) return;
      const botSeat = tr.seats[targetIdx];
      const hand = this.trucoHands.get(botSeat.playerId) ?? [];

      if (tr.pendingCall.kind === 'envido') {
        const score = calculateEnvidoScore(hand);
        const accept = score >= 24 || (score >= 20 && Math.random() < 0.45);
        this.applyTrucoSeatAction(
          targetIdx,
          botSeat,
          { game: 'truco', action: 'respond_call', accept },
          settings,
          getPlayer,
          cb
        );
        return;
      }

      if (tr.pendingCall.kind === 'truco') {
        const avgPower =
          hand.length > 0
            ? hand.reduce((acc, c) => acc + getTrucoPower(c), 0) / hand.length
            : 5;
        const accept = avgPower >= 6.5 || Math.random() < 0.4;
        this.applyTrucoSeatAction(
          targetIdx,
          botSeat,
          { game: 'truco', action: 'respond_call', accept },
          settings,
          getPlayer,
          cb
        );
        return;
      }
    }

    const turnIdx = tr.turnSeatIndex;
    const seat = tr.seats[turnIdx];
    if (!seat || !seat.isBot) return;
    const hand = this.trucoHands.get(seat.playerId) ?? [];
    if (hand.length === 0) return;

    // Bot may call Envido on round 0 with high score
    if (
      tr.currentRound === 0 &&
      !tr.envidoResolved &&
      tr.trucoLevel === 1 &&
      calculateEnvidoScore(hand) >= 27 &&
      Math.random() < 0.7
    ) {
      this.applyTrucoSeatAction(
        turnIdx,
        seat,
        { game: 'truco', action: 'call_envido', kind: 'envido' },
        settings,
        getPlayer,
        cb
      );
      return;
    }

    // Bot may call Truco if holding a strong card
    const maxPower = Math.max(...hand.map((c) => getTrucoPower(c)));
    if (tr.trucoLevel === 1 && maxPower >= 11 && Math.random() < 0.4) {
      this.applyTrucoSeatAction(
        turnIdx,
        seat,
        { game: 'truco', action: 'call_truco', kind: 'truco' },
        settings,
        getPlayer,
        cb
      );
      return;
    }

    // Play highest or mid card strategically
    let pickIdx = 0;
    let bestP = -1;
    hand.forEach((c, i) => {
      const p = getTrucoPower(c);
      if (p > bestP) {
        bestP = p;
        pickIdx = i;
      }
    });
    if (tr.currentRound === 0 && hand.length > 1 && Math.random() < 0.35) {
      pickIdx = Math.floor(Math.random() * hand.length);
    }

    this.trucoBotThinkAt = nowMs + 900;
    this.applyTrucoSeatAction(
      turnIdx,
      seat,
      { game: 'truco', action: 'play_card', cardIndex: pickIdx },
      settings,
      getPlayer,
      cb
    );
  }

  // ==================== 60 FPS TICK ====================
  tick(
    nowMs: number,
    dtSec: number,
    getPlayer: (id: string) => PlayerState | undefined,
    settings: RoomSettings,
    cb: MinigameEngineCallbacks
  ): void {
    // 1. Slots
    if (this.slots.phase === 'spinning') {
      const elapsed = nowMs - this.slots.spinStartedAt;
      let changed = false;

      if (!this.slots.reelStopped[0] && elapsed >= 850) {
        this.slots.reelStopped[0] = true;
        this.slots.reels[0] = this.slots.targetReels[0];
        cb.onSfx('tick');
        changed = true;
      }
      if (!this.slots.reelStopped[1] && elapsed >= 1450) {
        this.slots.reelStopped[1] = true;
        this.slots.reels[1] = this.slots.targetReels[1];
        cb.onSfx('tick');
        changed = true;
      }
      if (!this.slots.reelStopped[2] && elapsed >= 2050) {
        this.slots.reelStopped[2] = true;
        this.slots.reels[2] = this.slots.targetReels[2];
        this.slots.phase = 'result';

        const payout = evaluateSlotsPayout(this.slots.targetReels, this.slots.betAmount);
        this.slots.lastPayout = payout;
        this.slots.lastMessage =
          payout > 0
            ? `¡PREMIO! Ganaste $${payout.toLocaleString()}`
            : 'Sin combinación ganadora. ¡Intenta de nuevo!';

        const player = this.slots.activePlayerId
          ? getPlayer(this.slots.activePlayerId)
          : undefined;
        if (player) {
          const outcome = EconomyManager.resolveWin(player, this.slots.betAmount, payout, settings);
          cb.onEconomyOutcome(player, outcome);
        }
        cb.onSfx(payout > 0 ? 'coins' : 'cancel');
        changed = true;
      } else {
        const spinStep = Math.floor(elapsed / 90);
        for (let i = 0; i < 3; i++) {
          if (!this.slots.reelStopped[i]) {
            this.slots.reels[i] = SLOT_SYMBOLS[(spinStep + i * 2) % SLOT_SYMBOLS.length];
          }
        }
      }

      if (changed) cb.onStateDirty();
    }

    // 2. Blackjack
    if (this.blackjack.phase === 'betting' && this.blackjack.betTimerEndsAt) {
      if (nowMs >= this.blackjack.betTimerEndsAt) {
        this.dealBlackjackHand(cb);
        cb.onStateDirty();
      }
    } else if (this.blackjack.phase === 'dealer_turn') {
      if (nowMs - this.bjLastDealerStepAt >= 700) {
        this.bjLastDealerStepAt = nowMs;
        const evalDealer = evaluateBlackjackHand(this.blackjack.dealerCards);
        if (evalDealer.total < 17) {
          if (this.blackjack.deck.length < 2) this.blackjack.deck = createShuffledDeck();
          this.blackjack.dealerCards.push(this.blackjack.deck.pop()!);
          cb.onSfx('tick');
          cb.onStateDirty();
        } else {
          this.resolveBlackjackPayout(getPlayer, settings, cb);
        }
      }
    } else if (this.blackjack.phase === 'payout' && this.blackjack.payoutTimerEndsAt) {
      if (nowMs >= this.blackjack.payoutTimerEndsAt) {
        this.resetBlackjackForNextHand();
        cb.onStateDirty();
      }
    }

    // 3. Roulette
    if (this.roulette.phase === 'betting' && this.roulette.betTimerEndsAt) {
      if (nowMs >= this.roulette.betTimerEndsAt) {
        if (this.roulette.bets.length > 0) {
          this.startRouletteSpin(cb);
        } else {
          this.roulette.betTimerEndsAt = null;
        }
      }
    } else if (this.roulette.phase === 'spinning') {
      if (nowMs - this.roulette.spinStartedAt >= this.roulette.spinDurationMs) {
        this.finishRouletteSpin(getPlayer, settings, cb);
      }
    } else if (this.roulette.phase === 'result') {
      if (nowMs - this.roulette.spinStartedAt >= 4500) {
        this.roulette.phase = 'betting';
        this.roulette.bets = [];
        this.roulette.readyPlayerIds = [];
        this.roulette.winningNumber = null;
        this.roulette.statusMessage = 'Nueva ronda — ¡Hagan sus apuestas!';
        cb.onStateDirty();
      }
    }

    // 4. Horse Racing
    if (this.horse_racing.phase === 'betting' && this.horse_racing.betTimerEndsAt) {
      if (nowMs >= this.horse_racing.betTimerEndsAt) {
        if (this.horse_racing.bets.length > 0) {
          this.startHorseRace(cb);
        } else {
          this.horse_racing.betTimerEndsAt = null;
        }
      }
    } else if (this.horse_racing.phase === 'racing') {
      if (nowMs - this.horseLastSurgeAt >= 420) {
        this.horseLastSurgeAt = nowMs;
        for (let i = 0; i < 5; i++) {
          const horseOdds = RACING_HORSES[i].odds;
          const base = 17 - horseOdds * 0.45;
          const burst = (Math.random() - 0.35) * (9 + horseOdds * 0.65);
          this.horse_racing.speeds[i] = Math.max(7, base + burst);
        }
      }

      let finishedHorseId: number | null = null;
      for (let i = 0; i < 5; i++) {
        this.horse_racing.progress[i] = Math.min(
          100,
          this.horse_racing.progress[i] + this.horse_racing.speeds[i] * dtSec
        );
        if (this.horse_racing.progress[i] >= 100 && finishedHorseId === null) {
          finishedHorseId = RACING_HORSES[i].id;
        }
      }

      if (finishedHorseId !== null) {
        const winHorse = RACING_HORSES.find((h) => h.id === finishedHorseId)!;
        this.horse_racing.phase = 'result';
        this.horse_racing.winnerHorseId = finishedHorseId;
        this.horse_racing.resultTimerEndsAt = nowMs + 4800;
        this.horse_racing.statusMessage = `¡Ganó #${winHorse.id} ${winHorse.name} (x${winHorse.odds})!`;

        for (const bet of this.horse_racing.bets) {
          const player = getPlayer(bet.playerId);
          if (player) {
            const payout = bet.horseId === finishedHorseId ? bet.amount * winHorse.odds : 0;
            const outcome = EconomyManager.resolveWin(player, bet.amount, payout, settings);
            cb.onEconomyOutcome(player, outcome);
          }
        }
        cb.onSfx('coins');
        cb.onStateDirty();
      }
    } else if (this.horse_racing.phase === 'result' && this.horse_racing.resultTimerEndsAt) {
      if (nowMs >= this.horse_racing.resultTimerEndsAt) {
        this.horse_racing = {
          ...this.createInitialHorseRacing(),
          statusMessage: 'Nueva carrera — ¡Elige tu caballo!',
        };
        cb.onStateDirty();
      }
    }

    // 5. Poker (20s turn timeout + Bot turns + auto next hand)
    if (this.poker.phase !== 'waiting' && this.poker.phase !== 'showdown') {
      const activeSeat = this.poker.seats[this.poker.activeTurnIndex];
      if (activeSeat) {
        if (activeSeat.isBot && nowMs >= this.pokerBotThinkAt) {
          this.runPokerBotTurn(activeSeat, settings, getPlayer, cb);
        } else if (!activeSeat.isBot && this.poker.turnEndsAt && nowMs >= this.poker.turnEndsAt) {
          const toCall = Math.max(0, this.poker.currentBet - activeSeat.roundBet);
          this.applyPokerSeatMove(
            activeSeat,
            { game: 'poker', action: toCall === 0 ? 'check_call' : 'fold' },
            settings,
            getPlayer,
            cb
          );
        }
      }
    } else if (this.poker.phase === 'showdown' && this.poker.nextHandAt && nowMs >= this.poker.nextHandAt) {
      this.poker.phase = 'waiting';
      this.poker.nextHandAt = null;
      this.poker.communityCards = [];
      this.poker.pot = 0;
      this.poker.statusMessage = 'Listo para repartir la siguiente mano';
      for (const s of this.poker.seats) {
        s.hasCards = false;
        s.revealedCards = [];
        s.lastAction = '';
        s.handLabel = '';
        s.isWinner = false;
        s.wonAmount = 0;
      }
      cb.onStateDirty();
    }

    // 6. Truco (Bot turns + next hand auto-deal)
    if (this.truco.phase === 'playing') {
      const pendingBot = this.truco.pendingCall
        ? this.truco.seats.some((s) => s.team === this.truco.pendingCall?.targetTeam && s.isBot)
        : false;
      const turnBot = !this.truco.pendingCall && this.truco.seats[this.truco.turnSeatIndex]?.isBot;
      if ((pendingBot || turnBot) && nowMs >= this.trucoBotThinkAt) {
        this.runTrucoBotTurn(nowMs, settings, getPlayer, cb);
      }
    } else if (this.truco.phase === 'hand_result' && this.truco.nextHandAt && nowMs >= this.truco.nextHandAt) {
      this.dealTrucoHand(cb);
    }
  }
}
