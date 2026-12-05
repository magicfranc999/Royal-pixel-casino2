export type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export interface PlayingCard {
  rank: number; // 1 (As) to 13 (K)
  suit: Suit;
}

export type SpanishSuit = 'espada' | 'basto' | 'oro' | 'copa';

export interface SpanishCard {
  value: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 10 | 11 | 12;
  suit: SpanishSuit;
}

// 1. SLOTS
export type SlotSymbol = 'SEVEN' | 'DIAMOND' | 'BELL' | 'BAR' | 'CHERRY';

export interface SlotsGameState {
  phase: 'idle' | 'spinning' | 'result';
  activePlayerId: string | null;
  activePlayerName: string | null;
  betAmount: number;
  reels: [SlotSymbol, SlotSymbol, SlotSymbol];
  targetReels: [SlotSymbol, SlotSymbol, SlotSymbol];
  reelStopped: [boolean, boolean, boolean];
  spinStartedAt: number;
  lastPayout: number;
  lastMessage: string;
}

// 2. HI-LO (Carta Mayor o Menor)
export const HILO_MULTIPLIERS = [1, 1.5, 2, 3, 5, 8, 12];

export interface HiLoGameState {
  phase: 'betting' | 'playing' | 'result';
  activePlayerId: string | null;
  activePlayerName: string | null;
  betAmount: number;
  streak: number;
  multiplier: number;
  currentCard: PlayingCard | null;
  previousCards: PlayingCard[];
  deck: PlayingCard[];
  lastOutcome: 'hit' | 'push' | 'miss' | 'cashed' | null;
  lastMessage: string;
}

// 3. BLACKJACK
export interface BlackjackSeat {
  playerId: string;
  playerName: string;
  colorId: string;
  bet: number;
  cards: PlayingCard[];
  status: 'waiting_bet' | 'ready' | 'playing' | 'stood' | 'busted' | 'blackjack' | 'resolved';
  resultText: string;
  payout: number;
}

export interface BlackjackGameState {
  phase: 'betting' | 'player_turns' | 'dealer_turn' | 'payout';
  seats: BlackjackSeat[];
  dealerCards: PlayingCard[];
  dealerRevealed: boolean;
  activeSeatIndex: number;
  deck: PlayingCard[];
  betTimerEndsAt: number | null;
  payoutTimerEndsAt: number | null;
  statusMessage: string;
}

// 4. ROULETTE
export type RouletteBetKind =
  | 'red'
  | 'black'
  | 'even'
  | 'odd'
  | 'low'
  | 'high'
  | 'dozen1'
  | 'dozen2'
  | 'dozen3'
  | 'straight';

export interface RouletteBet {
  id: string;
  playerId: string;
  playerName: string;
  initials: string;
  colorHex: string;
  kind: RouletteBetKind;
  number?: number;
  amount: number;
}

export interface RouletteGameState {
  phase: 'betting' | 'spinning' | 'result';
  bets: RouletteBet[];
  readyPlayerIds: string[];
  betTimerEndsAt: number | null;
  spinStartedAt: number;
  spinDurationMs: number;
  winningNumber: number | null;
  history: number[];
  statusMessage: string;
}

export const ROULETTE_RED_NUMBERS = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const EUROPEAN_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

// 5. HORSE RACING
export interface HorseDefinition {
  id: number;
  name: string;
  colorHex: string;
  jockeyHex: string;
  odds: number;
}

export const RACING_HORSES: HorseDefinition[] = [
  { id: 1, name: 'Rayo Dorado', colorHex: '#FACC15', jockeyHex: '#991B1B', odds: 2 },
  { id: 2, name: 'Furia Roja', colorHex: '#EF4444', jockeyHex: '#FEF08A', odds: 3 },
  { id: 3, name: 'Cometa Azul', colorHex: '#38BDF8', jockeyHex: '#1E3A8A', odds: 5 },
  { id: 4, name: 'Sombra Verde', colorHex: '#10B981', jockeyHex: '#ECFDF5', odds: 8 },
  { id: 5, name: 'Relámpago', colorHex: '#C084FC', jockeyHex: '#FAF3E0', odds: 12 },
];

export interface HorseBet {
  playerId: string;
  playerName: string;
  colorHex: string;
  horseId: number;
  amount: number;
}

export interface HorseRacingGameState {
  phase: 'betting' | 'racing' | 'result';
  bets: HorseBet[];
  readyPlayerIds: string[];
  betTimerEndsAt: number | null;
  progress: [number, number, number, number, number];
  speeds: [number, number, number, number, number];
  winnerHorseId: number | null;
  resultTimerEndsAt: number | null;
  statusMessage: string;
}

// 6. POKER (TEXAS HOLD'EM PvP)
export type PokerPhase = 'waiting' | 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export interface PokerSeat {
  playerId: string;
  playerName: string;
  colorId: string;
  isBot: boolean;
  botChips: number;
  /** Empty in public STATE_SYNC except during showdown for non-folded players! */
  revealedCards: PlayingCard[];
  hasCards: boolean;
  roundBet: number;
  totalContribution: number;
  folded: boolean;
  allIn: boolean;
  actedThisRound: boolean;
  lastAction: string;
  handLabel: string;
  isWinner: boolean;
  wonAmount: number;
}

export interface PokerGameState {
  phase: PokerPhase;
  seats: PokerSeat[];
  dealerIndex: number;
  activeTurnIndex: number;
  smallBlind: number;
  bigBlind: number;
  pot: number;
  currentBet: number;
  minRaise: number;
  communityCards: PlayingCard[];
  turnEndsAt: number | null;
  nextHandAt: number | null;
  statusMessage: string;
}

// 7. TRUCO ARGENTINO (1v1 or 2v2)
export type TrucoTeam = 'A' | 'B';
export type TrucoMode = '1v1' | '2v2';
export type TrucoCallKind = 'truco' | 'retruco' | 'vale_cuatro';
export type EnvidoCallKind = 'envido' | 'real_envido' | 'falta_envido';

export interface TrucoSeat {
  playerId: string;
  playerName: string;
  colorId: string;
  team: TrucoTeam;
  isBot: boolean;
  hasPaidAnte: boolean;
  cardCount: number;
  speechBubble: string | null;
  speechExpiresAt: number;
}

export interface TrucoPlayedCard {
  playerId: string;
  playerName: string;
  team: TrucoTeam;
  card: SpanishCard;
}

export interface TrucoPendingCall {
  kind: 'envido' | 'truco';
  callerId: string;
  callerTeam: TrucoTeam;
  targetTeam: TrucoTeam;
  // Envido chain
  envidoChain?: EnvidoCallKind[];
  acceptedEnvidoPoints?: number;
  declinedEnvidoPoints?: number;
  // Truco level requested
  trucoTargetLevel?: 2 | 3 | 4;
}

export interface TrucoGameState {
  phase: 'lobby' | 'playing' | 'hand_result' | 'match_over';
  mode: TrucoMode;
  targetPoints: 15 | 30;
  entryAnte: number;
  pot: number;
  seats: TrucoSeat[];
  teamAScore: number;
  teamBScore: number;
  manoSeatIndex: number;
  turnSeatIndex: number;
  currentRound: 0 | 1 | 2;
  roundsPlayed: [TrucoPlayedCard[], TrucoPlayedCard[], TrucoPlayedCard[]];
  roundWinners: Array<TrucoTeam | 'tie' | null>;
  trucoLevel: 1 | 2 | 3 | 4;
  trucoOwnerTeam: TrucoTeam | null; // Team that accepted and holds the "Quiero" right to raise
  envidoResolved: boolean;
  pendingCall: TrucoPendingCall | null;
  winnerTeam: TrucoTeam | null;
  nextHandAt: number | null;
  statusMessage: string;
}

export type GameDisplayMode = 'tv_table' | 'mobile_arcade';

export type GameSessionData =
  | { gameType: 'slots'; state: SlotsGameState }
  | { gameType: 'high_low'; state: HiLoGameState }
  | { gameType: 'blackjack'; state: BlackjackGameState }
  | { gameType: 'roulette'; state: RouletteGameState }
  | { gameType: 'horse_racing'; state: HorseRacingGameState }
  | { gameType: 'poker'; state: PokerGameState }
  | { gameType: 'truco'; state: TrucoGameState };

export interface GameSession {
  sessionId: string;
  stationId: 'slots' | 'high_low' | 'blackjack' | 'roulette' | 'horse_racing' | 'poker' | 'truco';
  displayMode: GameDisplayMode;
  playerIds: string[];
  createdAt: number;
  data: GameSessionData;
}

export interface ActiveGamesSnapshot {
  slots: SlotsGameState;
  high_low: HiLoGameState;
  blackjack: BlackjackGameState;
  roulette: RouletteGameState;
  horse_racing: HorseRacingGameState;
  poker: PokerGameState;
  truco: TrucoGameState;
}

export type MinigameActionPayload =
  | { game: 'slots'; action: 'spin'; betAmount: number }
  | { game: 'high_low'; action: 'start'; betAmount: number }
  | { game: 'high_low'; action: 'guess'; choice: 'higher' | 'lower' }
  | { game: 'high_low'; action: 'cashout' }
  | { game: 'blackjack'; action: 'bet'; amount: number }
  | { game: 'blackjack'; action: 'hit' }
  | { game: 'blackjack'; action: 'stand' }
  | { game: 'blackjack'; action: 'double' }
  | { game: 'blackjack'; action: 'new_hand' }
  | { game: 'roulette'; action: 'place_bet'; kind: RouletteBetKind; number?: number; amount: number }
  | { game: 'roulette'; action: 'clear_bets' }
  | { game: 'roulette'; action: 'ready' }
  | { game: 'horse_racing'; action: 'place_bet'; horseId: number; amount: number }
  | { game: 'horse_racing'; action: 'ready' }
  | { game: 'poker'; action: 'set_blinds'; smallBlind: number }
  | { game: 'poker'; action: 'add_bot' }
  | { game: 'poker'; action: 'remove_bots' }
  | { game: 'poker'; action: 'start_hand' }
  | { game: 'poker'; action: 'check_call' }
  | { game: 'poker'; action: 'raise'; amount: number }
  | { game: 'poker'; action: 'all_in' }
  | { game: 'poker'; action: 'fold' }
  | { game: 'truco'; action: 'configure'; mode: TrucoMode; targetPoints: 15 | 30; entryAnte: number }
  | { game: 'truco'; action: 'add_bot' }
  | { game: 'truco'; action: 'remove_bots' }
  | { game: 'truco'; action: 'start_match' }
  | { game: 'truco'; action: 'play_card'; cardIndex: number }
  | { game: 'truco'; action: 'call_envido'; kind: EnvidoCallKind }
  | { game: 'truco'; action: 'call_truco'; kind: TrucoCallKind }
  | { game: 'truco'; action: 'respond_call'; accept: boolean }
  | { game: 'truco'; action: 'fold' };
