import { EconomyManager, EconomyOutcome } from './EconomyManager';
import { GameRegistry, getStationDisplayMode } from './GameRegistry';
import {
  createShuffledDeck,
  evaluateBlackjackHand,
  evaluateRouletteBet,
  evaluateSlotsPayout,
  PrivateHandPush,
} from './MinigameEngine';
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
  BlackjackGameState,
  EnvidoCallKind,
  EUROPEAN_WHEEL_ORDER,
  GameDisplayMode,
  GameSession,
  HILO_MULTIPLIERS,
  HiLoGameState,
  HorseRacingGameState,
  MinigameActionPayload,
  PlayingCard,
  PokerGameState,
  PokerSeat,
  RACING_HORSES,
  ROULETTE_RED_NUMBERS,
  RouletteGameState,
  SlotSymbol,
  SlotsGameState,
  SpanishCard,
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

export interface SessionEngineCallbacks {
  onEconomyOutcome: (
    player: PlayerState,
    outcome: EconomyOutcome,
    displayMode: GameDisplayMode
  ) => void;
  onNotify: (playerId: string | undefined, text: string, tone: 'info' | 'gold' | 'alert') => void;
  onSendPrivateHand: (push: PrivateHandPush & { sessionId?: string }) => void;
  onSfx: (kind: 'confirm' | 'cancel' | 'coins' | 'tick') => void;
  onStateDirty: () => void;
}

interface SessionRuntime {
  session: GameSession;
  // Per-session private/internal state (never leaked in snapshot)
  pokerDeck: PlayingCard[];
  pokerHoleCards: Map<string, PlayingCard[]>;
  trucoHands: Map<string, SpanishCard[]>;
  bjLastDealerStepAt: number;
  horseLastSurgeAt: number;
  pokerBotThinkAt: number;
  trucoBotThinkAt: number;
}

export class SessionManager {
  private sessions = new Map<string, SessionRuntime>();
  private nextSeq = 1;

  resetAll(): void {
    this.sessions.clear();
    this.nextSeq = 1;
  }

  private createInitialSlots(player?: PlayerState): SlotsGameState {
    return {
      phase: 'idle',
      activePlayerId: player?.id ?? null,
      activePlayerName: player?.name ?? null,
      betAmount: 50,
      reels: ['SEVEN', 'DIAMOND', 'SEVEN'],
      targetReels: ['SEVEN', 'DIAMOND', 'SEVEN'],
      reelStopped: [true, true, true],
      spinStartedAt: 0,
      lastPayout: 0,
      lastMessage: 'Elige tu apuesta y pulsa GIRAR',
    };
  }

  private createInitialHiLo(player?: PlayerState): HiLoGameState {
    return {
      phase: 'betting',
      activePlayerId: player?.id ?? null,
      activePlayerName: player?.name ?? null,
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

  private createRuntime(
    sessionId: string,
    stationId: Exclude<StationId, 'cashier'>,
    displayMode: GameDisplayMode,
    player?: PlayerState
  ): SessionRuntime {
    let data: GameSession['data'];
    switch (stationId) {
      case 'slots':
        data = { gameType: 'slots', state: this.createInitialSlots(player) };
        break;
      case 'high_low':
        data = { gameType: 'high_low', state: this.createInitialHiLo(player) };
        break;
      case 'blackjack':
        data = { gameType: 'blackjack', state: this.createInitialBlackjack() };
        break;
      case 'roulette':
        data = { gameType: 'roulette', state: this.createInitialRoulette() };
        break;
      case 'horse_racing':
        data = { gameType: 'horse_racing', state: this.createInitialHorseRacing() };
        break;
      case 'poker':
        data = { gameType: 'poker', state: this.createInitialPoker() };
        break;
      case 'truco':
        data = { gameType: 'truco', state: this.createInitialTruco() };
        break;
    }

    return {
      session: {
        sessionId,
        stationId,
        displayMode,
        playerIds: [],
        createdAt: Date.now(),
        data,
      },
      pokerDeck: [],
      pokerHoleCards: new Map(),
      trucoHands: new Map(),
      bjLastDealerStepAt: 0,
      horseLastSurgeAt: 0,
      pokerBotThinkAt: 0,
      trucoBotThinkAt: 0,
    };
  }

  enterStation(
    player: PlayerState,
    stationId: Exclude<StationId, 'cashier'>,
    cb?: SessionEngineCallbacks
  ): GameSession | null {
    const mode = getStationDisplayMode(stationId);
    if (mode === 'cashier') return null;

    // 1. Mobile Arcade (Exclusive private session per player)
    if (mode === 'mobile_arcade') {
      const sessionId = `${stationId}_${player.id}`;
      let runtime = this.sessions.get(sessionId);
      if (!runtime) {
        runtime = this.createRuntime(sessionId, stationId, 'mobile_arcade', player);
        this.sessions.set(sessionId, runtime);
      }
      if (!runtime.session.playerIds.includes(player.id)) {
        runtime.session.playerIds.push(player.id);
      }
      player.currentSessionId = sessionId;
      return runtime.session;
    }

    // 2. TV Table (Join existing open session with capacity, or create new instance)
    const stationDef = GameRegistry.getStation(stationId);
    const defaultMax = stationDef?.maxPlayers ?? 6;
    let targetRuntime: SessionRuntime | undefined;

    for (const rt of this.sessions.values()) {
      if (rt.session.stationId !== stationId || rt.session.displayMode !== 'tv_table') continue;
      if (rt.session.playerIds.includes(player.id)) {
        targetRuntime = rt;
        break;
      }

      if (rt.session.data.gameType === 'truco') {
        const tr = rt.session.data.state;
        const maxTruco = tr.mode === '1v1' ? 2 : 4;
        if (tr.phase === 'lobby' && tr.seats.length < maxTruco) {
          targetRuntime = rt;
          break;
        }
      } else if (rt.session.data.gameType === 'blackjack') {
        const bj = rt.session.data.state;
        if (bj.seats.length < 4 && rt.session.playerIds.length < 4) {
          targetRuntime = rt;
          break;
        }
      } else if (rt.session.data.gameType === 'poker') {
        const pk = rt.session.data.state;
        if (pk.seats.length < 6) {
          targetRuntime = rt;
          break;
        }
      } else if (rt.session.playerIds.length < defaultMax) {
        targetRuntime = rt;
        break;
      }
    }

    if (!targetRuntime) {
      const sessionId = `${stationId}_${this.nextSeq++}`;
      targetRuntime = this.createRuntime(sessionId, stationId, 'tv_table', player);
      this.sessions.set(sessionId, targetRuntime);
    }

    if (!targetRuntime.session.playerIds.includes(player.id)) {
      targetRuntime.session.playerIds.push(player.id);
    }
    player.currentSessionId = targetRuntime.session.sessionId;

    // Initialize player's seat inside this specific session
    const data = targetRuntime.session.data;
    if (data.gameType === 'blackjack') {
      const bj = data.state;
      if (!bj.seats.some((s) => s.playerId === player.id) && bj.seats.length < 4) {
        bj.seats.push({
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
    } else if (data.gameType === 'poker') {
      const pk = data.state;
      const existing = pk.seats.find((s) => s.playerId === player.id);
      if (!existing && pk.seats.length < 6) {
        pk.seats.push({
          playerId: player.id,
          playerName: player.name,
          colorId: player.colorId,
          isBot: false,
          botChips: 0,
          revealedCards: [],
          hasCards: false,
          roundBet: 0,
          totalContribution: 0,
          folded: pk.phase !== 'waiting',
          allIn: false,
          actedThisRound: false,
          lastAction: pk.phase !== 'waiting' ? 'Esperando mano' : '',
          handLabel: '',
          isWinner: false,
          wonAmount: 0,
        });
      } else if (existing && pk.phase !== 'waiting' && cb) {
        cb.onSendPrivateHand({
          playerId: player.id,
          stationId: 'poker',
          sessionId: targetRuntime.session.sessionId,
          pokerCards: [...(targetRuntime.pokerHoleCards.get(player.id) ?? [])],
        });
      }
    } else if (data.gameType === 'truco') {
      const tr = data.state;
      const existing = tr.seats.find((s) => s.playerId === player.id);
      const maxSeats = tr.mode === '1v1' ? 2 : 4;
      if (!existing && tr.phase === 'lobby' && tr.seats.length < maxSeats) {
        const team: TrucoTeam = tr.seats.length % 2 === 0 ? 'A' : 'B';
        tr.seats.push({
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
      } else if (existing && tr.phase === 'playing' && cb) {
        const cards = targetRuntime.trucoHands.get(player.id) ?? [];
        cb.onSendPrivateHand({
          playerId: player.id,
          stationId: 'truco',
          sessionId: targetRuntime.session.sessionId,
          trucoCards: [...cards],
          envidoScore: calculateEnvidoScore(cards),
        });
      }
    }

    return targetRuntime.session;
  }

  canExitSession(_player: PlayerState): { ok: boolean; reason?: string } {
    // Players are always permitted to exit a table and return to the lobby
    return { ok: true };
  }

  exitSession(player: PlayerState): void {
    const sid = player.currentSessionId;
    player.currentSessionId = null;
    if (!sid) return;

    const rt = this.sessions.get(sid);
    if (!rt) return;

    rt.session.playerIds = rt.session.playerIds.filter((id) => id !== player.id);

    const data = rt.session.data;
    if (data.gameType === 'blackjack') {
      data.state.seats = data.state.seats.filter((s) => s.playerId !== player.id);
      if (data.state.seats.length === 0) {
        this.resetBlackjackForNextHand(data.state);
      } else if (data.state.phase === 'player_turns') {
        const hasPlaying = data.state.seats.some((s) => s.status === 'playing');
        if (!hasPlaying) {
          data.state.phase = 'dealer_turn';
          data.state.dealerRevealed = true;
          data.state.activeSeatIndex = -1;
          data.state.statusMessage = 'Turno del Crupier…';
          rt.bjLastDealerStepAt = performance.now();
        } else if (
          data.state.activeSeatIndex >= data.state.seats.length ||
          data.state.seats[data.state.activeSeatIndex]?.status !== 'playing'
        ) {
          let nextIdx = 0;
          while (
            nextIdx < data.state.seats.length &&
            data.state.seats[nextIdx].status !== 'playing'
          ) {
            nextIdx++;
          }
          data.state.activeSeatIndex = nextIdx < data.state.seats.length ? nextIdx : -1;
          if (data.state.activeSeatIndex === -1) {
            data.state.phase = 'dealer_turn';
            data.state.dealerRevealed = true;
            data.state.statusMessage = 'Turno del Crupier…';
            rt.bjLastDealerStepAt = performance.now();
          }
        }
      }
    } else if (data.gameType === 'roulette') {
      if (data.state.phase === 'betting') {
        const mine = data.state.bets.filter((b) => b.playerId === player.id);
        const refund = mine.reduce((acc, b) => acc + b.amount, 0);
        if (refund > 0) {
          player.balance += refund;
        }
        data.state.bets = data.state.bets.filter((b) => b.playerId !== player.id);
        data.state.readyPlayerIds = data.state.readyPlayerIds.filter((id) => id !== player.id);
        if (data.state.bets.length === 0) {
          data.state.betTimerEndsAt = null;
        }
      }
    } else if (data.gameType === 'horse_racing') {
      if (data.state.phase === 'betting') {
        const mine = data.state.bets.filter((b) => b.playerId === player.id);
        const refund = mine.reduce((acc, b) => acc + b.amount, 0);
        if (refund > 0) {
          player.balance += refund;
        }
        data.state.bets = data.state.bets.filter((b) => b.playerId !== player.id);
        data.state.readyPlayerIds = data.state.readyPlayerIds.filter((id) => id !== player.id);
        if (data.state.bets.length === 0) {
          data.state.betTimerEndsAt = null;
        }
      }
    } else if (data.gameType === 'poker') {
      data.state.seats = data.state.seats.filter((s) => s.playerId !== player.id);
      rt.pokerHoleCards.delete(player.id);
      const humansLeft = data.state.seats.filter((s) => !s.isBot).length;
      if (humansLeft === 0) {
        this.sessions.delete(sid);
        return;
      }
      if (data.state.phase !== 'waiting' && data.state.phase !== 'showdown') {
        const alive = data.state.seats.filter((s) => !s.folded);
        if (alive.length <= 1) {
          if (alive.length === 1) {
            alive[0].isWinner = true;
            alive[0].wonAmount = data.state.pot;
            data.state.statusMessage = `${alive[0].playerName} gana el pozo ($${data.state.pot})`;
          }
          data.state.phase = 'showdown';
          data.state.nextHandAt = performance.now() + 4000;
        } else if (data.state.activeTurnIndex >= data.state.seats.length) {
          data.state.activeTurnIndex = 0;
        }
      }
    } else if (data.gameType === 'truco') {
      data.state.seats = data.state.seats.filter((s) => s.playerId !== player.id);
      rt.trucoHands.delete(player.id);
      const humansLeft = data.state.seats.filter((s) => !s.isBot).length;
      if (humansLeft === 0) {
        this.sessions.delete(sid);
        return;
      }
      if (data.state.phase === 'playing' || data.state.phase === 'hand_result') {
        data.state.phase = 'lobby';
        data.state.statusMessage = 'Un jugador abandonó la mesa. Partida en pausa.';
      }
    } else if (data.gameType === 'high_low') {
      if (data.state.phase === 'playing') {
        if (data.state.streak > 0) {
          const pot = Math.round(data.state.betAmount * data.state.multiplier);
          player.balance += pot;
        }
        data.state.phase = 'betting';
        data.state.streak = 0;
        data.state.multiplier = 1;
      }
    } else if (data.gameType === 'slots') {
      if (data.state.phase === 'spinning') {
        data.state.phase = 'idle';
        data.state.reelStopped = [true, true, true];
      }
    }

    // Destroy session ONLY when empty
    if (rt.session.playerIds.length === 0) {
      this.sessions.delete(sid);
    }
  }

  getSession(sessionId: string | null): GameSession | undefined {
    if (!sessionId) return undefined;
    return this.sessions.get(sessionId)?.session;
  }

  getPrivateHandForPlayer(
    playerId: string,
    sessionId: string | null
  ): { pokerCards?: PlayingCard[]; trucoCards?: SpanishCard[]; envidoScore?: number } {
    if (!sessionId) return {};
    const rt = this.sessions.get(sessionId);
    if (!rt) return {};
    if (rt.session.stationId === 'poker') {
      return { pokerCards: [...(rt.pokerHoleCards.get(playerId) ?? [])] };
    }
    if (rt.session.stationId === 'truco') {
      const cards = rt.trucoHands.get(playerId) ?? [];
      return {
        trucoCards: [...cards],
        envidoScore: calculateEnvidoScore(cards),
      };
    }
    return {};
  }

  isAnyLiveSessionAnimating(): boolean {
    for (const rt of this.sessions.values()) {
      const d = rt.session.data;
      if (d.gameType === 'slots' && d.state.phase === 'spinning') return true;
      if (d.gameType === 'roulette' && d.state.phase === 'spinning') return true;
      if (d.gameType === 'horse_racing' && d.state.phase === 'racing') return true;
    }
    return false;
  }

  private sanitizeSession(rt: SessionRuntime, nowMs: number): GameSession {
    const s = rt.session;
    let clonedData: GameSession['data'];
    switch (s.data.gameType) {
      case 'slots':
        clonedData = {
          gameType: 'slots',
          state: {
            ...s.data.state,
            reels: [...s.data.state.reels],
            targetReels: [...s.data.state.targetReels],
            reelStopped: [...s.data.state.reelStopped],
          },
        };
        break;
      case 'high_low':
        clonedData = {
          gameType: 'high_low',
          state: {
            ...s.data.state,
            previousCards: [...s.data.state.previousCards],
            deck: [],
          },
        };
        break;
      case 'blackjack':
        clonedData = {
          gameType: 'blackjack',
          state: {
            ...s.data.state,
            seats: s.data.state.seats.map((seat) => ({ ...seat, cards: [...seat.cards] })),
            dealerCards: s.data.state.dealerRevealed
              ? [...s.data.state.dealerCards]
              : s.data.state.dealerCards.slice(0, 1),
            deck: [],
          },
        };
        break;
      case 'roulette':
        clonedData = {
          gameType: 'roulette',
          state: {
            ...s.data.state,
            bets: [...s.data.state.bets],
            readyPlayerIds: [...s.data.state.readyPlayerIds],
            history: [...s.data.state.history],
          },
        };
        break;
      case 'horse_racing':
        clonedData = {
          gameType: 'horse_racing',
          state: {
            ...s.data.state,
            bets: [...s.data.state.bets],
            readyPlayerIds: [...s.data.state.readyPlayerIds],
            progress: [...s.data.state.progress],
            speeds: [...s.data.state.speeds],
          },
        };
        break;
      case 'poker': {
        const pk = s.data.state;
        clonedData = {
          gameType: 'poker',
          state: {
            ...pk,
            communityCards: [...pk.communityCards],
            seats: pk.seats.map((seat) => ({
              ...seat,
              revealedCards:
                pk.phase === 'showdown' && !seat.folded
                  ? [...(rt.pokerHoleCards.get(seat.playerId) ?? [])]
                  : [],
            })),
          },
        };
        break;
      }
      case 'truco': {
        const tr = s.data.state;
        clonedData = {
          gameType: 'truco',
          state: {
            ...tr,
            roundsPlayed: [
              [...tr.roundsPlayed[0]],
              [...tr.roundsPlayed[1]],
              [...tr.roundsPlayed[2]],
            ],
            roundWinners: [...tr.roundWinners],
            seats: tr.seats.map((seat) => ({
              ...seat,
              speechBubble: seat.speechExpiresAt > nowMs ? seat.speechBubble : null,
            })),
          },
        };
        break;
      }
    }

    return {
      sessionId: s.sessionId,
      stationId: s.stationId,
      displayMode: s.displayMode,
      playerIds: [...s.playerIds],
      createdAt: s.createdAt,
      data: clonedData,
    };
  }

  getSessionsSnapshot(): Record<string, GameSession> {
    const now = performance.now();
    const record: Record<string, GameSession> = {};
    for (const [id, rt] of this.sessions.entries()) {
      record[id] = this.sanitizeSession(rt, now);
    }
    return record;
  }

  // ==================== ISOLATED ACTION ROUTING ====================
  handleAction(
    player: PlayerState,
    payload: MinigameActionPayload,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    if (player.status !== 'active' || !player.currentSessionId) return;
    const rt = this.sessions.get(player.currentSessionId);
    if (!rt) return;
    if (rt.session.stationId !== payload.game) return;

    const d = rt.session.data;
    if (d.gameType === 'slots' && payload.game === 'slots') {
      this.handleSlotsAction(rt, d.state, player, payload, settings, cb);
    } else if (d.gameType === 'high_low' && payload.game === 'high_low') {
      this.handleHiLoAction(rt, d.state, player, payload, settings, cb);
    } else if (d.gameType === 'blackjack' && payload.game === 'blackjack') {
      this.handleBlackjackAction(rt, d.state, player, payload, settings, cb);
    } else if (d.gameType === 'roulette' && payload.game === 'roulette') {
      this.handleRouletteAction(rt, d.state, player, payload, settings, cb);
    } else if (d.gameType === 'horse_racing' && payload.game === 'horse_racing') {
      this.handleHorseAction(rt, d.state, player, payload, settings, cb);
    } else if (d.gameType === 'poker' && payload.game === 'poker') {
      this.handlePokerAction(rt, d.state, player, payload, settings, getPlayer, cb);
    } else if (d.gameType === 'truco' && payload.game === 'truco') {
      this.handleTrucoAction(rt, d.state, player, payload, settings, getPlayer, cb);
    }
  }

  // ==================== 1. SLOTS (MOBILE ARCADE) ====================
  private handleSlotsAction(
    rt: SessionRuntime,
    sl: SlotsGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'slots' }>,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
    if (payload.action !== 'spin') return;
    if (sl.phase === 'spinning') {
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

    rt.session.data = {
      gameType: 'slots',
      state: {
        phase: 'spinning',
        activePlayerId: player.id,
        activePlayerName: player.name,
        betAmount: bet.amount,
        reels: sl.reels,
        targetReels: target,
        reelStopped: [false, false, false],
        spinStartedAt: performance.now(),
        lastPayout: 0,
        lastMessage: `Apostaste $${bet.amount} — ¡Girando!`,
      },
    };
    cb.onSfx('confirm');
    cb.onStateDirty();
  }

  // ==================== 2. HI-LO (MOBILE ARCADE) ====================
  private handleHiLoAction(
    rt: SessionRuntime,
    hl: HiLoGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'high_low' }>,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
    if (payload.action === 'start') {
      if (hl.phase === 'playing') {
        cb.onNotify(player.id, 'Tienes una mano en curso en Mayor o Menor.', 'info');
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
      rt.session.data = {
        gameType: 'high_low',
        state: {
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
          lastMessage: '¿La próxima carta será MAYOR o MENOR?',
        },
      };
      cb.onSfx('confirm');
      cb.onStateDirty();
      return;
    }

    if (hl.phase !== 'playing' || hl.activePlayerId !== player.id) return;

    if (payload.action === 'guess') {
      const cur = hl.currentCard;
      if (!cur) return;
      if (hl.deck.length === 0) hl.deck = createShuffledDeck();
      const next = hl.deck.pop()!;
      hl.previousCards = [...hl.previousCards.slice(-4), cur];
      hl.currentCard = next;

      if (next.rank === cur.rank) {
        hl.phase = 'result';
        hl.lastOutcome = 'push';
        hl.lastMessage = `Empate exacto — Push. Devuelto $${hl.betAmount}.`;
        const outcome = EconomyManager.resolveWin(player, hl.betAmount, hl.betAmount, settings);
        cb.onEconomyOutcome(player, outcome, 'mobile_arcade');
        cb.onSfx('tick');
        cb.onStateDirty();
        return;
      }

      const isHigher = next.rank > cur.rank;
      const guessedRight =
        (payload.choice === 'higher' && isHigher) ||
        (payload.choice === 'lower' && !isHigher);

      if (guessedRight) {
        const nextStreak = hl.streak + 1;
        const multIdx = Math.min(nextStreak, HILO_MULTIPLIERS.length - 1);
        const mult = HILO_MULTIPLIERS[multIdx];
        hl.streak = nextStreak;
        hl.multiplier = mult;
        hl.lastOutcome = 'hit';
        const pot = Math.round(hl.betAmount * mult);
        hl.lastMessage = `¡Acierto x${mult}! Pozo: $${pot.toLocaleString()}.`;
        cb.onSfx('coins');
        cb.onStateDirty();
      } else {
        hl.phase = 'result';
        hl.lastOutcome = 'miss';
        hl.lastMessage = 'Fallaste — Perdiste la racha.';
        const outcome = EconomyManager.resolveWin(player, hl.betAmount, 0, settings);
        cb.onEconomyOutcome(player, outcome, 'mobile_arcade');
        cb.onSfx('cancel');
        cb.onStateDirty();
      }
    } else if (payload.action === 'cashout') {
      if (hl.streak <= 0) {
        cb.onNotify(player.id, 'Acierta al menos una carta antes de cobrar.', 'info');
        return;
      }
      const totalPayout = Math.round(hl.betAmount * hl.multiplier);
      hl.phase = 'result';
      hl.lastOutcome = 'cashed';
      hl.lastMessage = `Cobraste $${totalPayout.toLocaleString()} (x${hl.multiplier}).`;
      const outcome = EconomyManager.resolveWin(player, hl.betAmount, totalPayout, settings);
      cb.onEconomyOutcome(player, outcome, 'mobile_arcade');
      cb.onSfx('coins');
      cb.onStateDirty();
    }
  }

  // ==================== 3. BLACKJACK ====================
  private handleBlackjackAction(
    rt: SessionRuntime,
    bj: BlackjackGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'blackjack' }>,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
    if (payload.action === 'new_hand') {
      if (bj.phase === 'payout') {
        this.resetBlackjackForNextHand(bj);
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
        this.dealBlackjackHand(rt, bj, cb);
      } else if (!bj.betTimerEndsAt) {
        bj.betTimerEndsAt = performance.now() + 12000;
        bj.statusMessage = 'Apuestas abiertas — Esperando al resto de la mesa…';
      }
      cb.onStateDirty();
      return;
    }

    if (bj.phase !== 'player_turns') return;
    const activeSeat = bj.seats[bj.activeSeatIndex];
    if (!activeSeat || activeSeat.playerId !== player.id || activeSeat.status !== 'playing') return;

    if (payload.action === 'hit') {
      if (bj.deck.length < 4) bj.deck = createShuffledDeck();
      activeSeat.cards.push(bj.deck.pop()!);
      const evalHand = evaluateBlackjackHand(activeSeat.cards);
      cb.onSfx('tick');
      if (evalHand.isBust) {
        activeSeat.status = 'busted';
        activeSeat.resultText = 'SE PASÓ';
        this.advanceBlackjackTurn(rt, bj, cb);
      } else if (evalHand.total === 21) {
        activeSeat.status = 'stood';
        this.advanceBlackjackTurn(rt, bj, cb);
      }
      cb.onStateDirty();
    } else if (payload.action === 'stand') {
      activeSeat.status = 'stood';
      cb.onSfx('confirm');
      this.advanceBlackjackTurn(rt, bj, cb);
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
      this.advanceBlackjackTurn(rt, bj, cb);
      cb.onStateDirty();
    }
  }

  private dealBlackjackHand(rt: SessionRuntime, bj: BlackjackGameState, cb: SessionEngineCallbacks): void {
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
    this.advanceBlackjackTurn(rt, bj, cb);
  }

  private advanceBlackjackTurn(rt: SessionRuntime, bj: BlackjackGameState, cb: SessionEngineCallbacks): void {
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
      rt.bjLastDealerStepAt = performance.now();
      cb.onSfx('tick');
    }
  }

  private resolveBlackjackPayout(
    bj: BlackjackGameState,
    getPlayer: (id: string) => PlayerState | undefined,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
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
        cb.onEconomyOutcome(player, outcome, 'tv_table');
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

  private resetBlackjackForNextHand(bj: BlackjackGameState): void {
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
    rt: SessionRuntime,
    r: RouletteGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'roulette' }>,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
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
      if (r.bets.length === 0) r.betTimerEndsAt = null;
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

      const occupants = rt.session.playerIds;
      const bettors = Array.from(new Set(r.bets.map((b) => b.playerId)));
      const checkList = occupants.length > 0 ? occupants : bettors;
      const allReady = checkList.every((id) => r.readyPlayerIds.includes(id));

      if (allReady && r.bets.length > 0) {
        this.startRouletteSpin(r, cb);
      } else {
        cb.onStateDirty();
      }
    }
  }

  private startRouletteSpin(r: RouletteGameState, cb: SessionEngineCallbacks): void {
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
    r: RouletteGameState,
    getPlayer: (id: string) => PlayerState | undefined,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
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
        cb.onEconomyOutcome(player, outcome, 'tv_table');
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
    rt: SessionRuntime,
    hr: HorseRacingGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'horse_racing' }>,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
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

      const occupants = rt.session.playerIds;
      const allReady =
        occupants.length > 0 && occupants.every((id) => hr.readyPlayerIds.includes(id));

      if (allReady) {
        this.startHorseRace(rt, hr, cb);
      } else {
        cb.onStateDirty();
      }
    } else if (payload.action === 'ready') {
      if (!hr.readyPlayerIds.includes(player.id)) {
        hr.readyPlayerIds.push(player.id);
      }
      const occupants = rt.session.playerIds;
      const allReady =
        occupants.length > 0 && occupants.every((id) => hr.readyPlayerIds.includes(id));
      if (allReady && hr.bets.length > 0) {
        this.startHorseRace(rt, hr, cb);
      }
    }
  }

  private startHorseRace(
    rt: SessionRuntime,
    hr: HorseRacingGameState,
    cb: SessionEngineCallbacks
  ): void {
    hr.phase = 'racing';
    hr.betTimerEndsAt = null;
    hr.progress = [0, 0, 0, 0, 0];
    hr.speeds = [14, 13, 12, 11, 10];
    hr.winnerHorseId = null;
    hr.statusMessage = '¡Largaron! ¡Comienza la carrera!';
    rt.horseLastSurgeAt = performance.now();
    cb.onSfx('confirm');
    cb.onStateDirty();
  }

  // ==================== 6. POKER ====================
  private handlePokerAction(
    rt: SessionRuntime,
    pk: PokerGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'poker' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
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
        playerId: `bot_${rt.session.sessionId}_${botCount + 1}`,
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
      this.startPokerHand(rt, pk, settings, getPlayer, cb);
      return;
    }

    if (pk.phase === 'waiting' || pk.phase === 'showdown') return;
    const activeSeat = pk.seats[pk.activeTurnIndex];
    if (!activeSeat || activeSeat.playerId !== player.id) return;

    this.applyPokerSeatMove(rt, pk, activeSeat, payload, settings, getPlayer, cb);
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
    rt: SessionRuntime,
    pk: PokerGameState,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    if (pk.seats.length < 2) {
      cb.onNotify(undefined, 'Se necesitan al menos 2 jugadores (o Bots) para repartir.', 'info');
      return;
    }

    rt.pokerDeck = createShuffledDeck();
    rt.pokerHoleCards.clear();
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

      const hole: PlayingCard[] = [rt.pokerDeck.pop()!, rt.pokerDeck.pop()!];
      rt.pokerHoleCards.set(s.playerId, hole);
      s.hasCards = true;

      if (!s.isBot) {
        cb.onSendPrivateHand({
          playerId: s.playerId,
          stationId: 'poker',
          sessionId: rt.session.sessionId,
          pokerCards: [...hole],
        });
      }
    }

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
    this.schedulePokerTurn(rt, pk, cb);
  }

  private schedulePokerTurn(
    rt: SessionRuntime,
    pk: PokerGameState,
    cb: SessionEngineCallbacks
  ): void {
    const activeSeat = pk.seats[pk.activeTurnIndex];
    if (!activeSeat) return;

    pk.turnEndsAt = performance.now() + 20000;
    pk.statusMessage = `Turno de ${activeSeat.playerName}`;
    if (activeSeat.isBot) {
      rt.pokerBotThinkAt = performance.now() + 850;
    }
    cb.onStateDirty();
  }

  private applyPokerSeatMove(
    rt: SessionRuntime,
    pk: PokerGameState,
    seat: PokerSeat,
    payload: Extract<MinigameActionPayload, { game: 'poker' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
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

    this.advancePokerFlow(rt, pk, settings, getPlayer, cb);
  }

  private advancePokerFlow(
    rt: SessionRuntime,
    pk: PokerGameState,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    const alive = pk.seats.filter((s) => !s.folded);

    if (alive.length === 1) {
      this.finishPokerHand(pk, [alive[0]], 'Por retiro', settings, getPlayer, cb);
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
      this.schedulePokerTurn(rt, pk, cb);
      return;
    }

    for (const s of pk.seats) {
      s.roundBet = 0;
      s.actedThisRound = false;
    }
    pk.currentBet = 0;
    pk.minRaise = pk.bigBlind;

    if (pk.phase === 'preflop') {
      pk.communityCards.push(rt.pokerDeck.pop()!, rt.pokerDeck.pop()!, rt.pokerDeck.pop()!);
      pk.phase = 'flop';
    } else if (pk.phase === 'flop') {
      pk.communityCards.push(rt.pokerDeck.pop()!);
      pk.phase = 'turn';
    } else if (pk.phase === 'turn') {
      pk.communityCards.push(rt.pokerDeck.pop()!);
      pk.phase = 'river';
    } else if (pk.phase === 'river') {
      this.resolvePokerShowdown(rt, pk, settings, getPlayer, cb);
      return;
    }

    if (canAct.length <= 1) {
      while (pk.communityCards.length < 5) {
        pk.communityCards.push(rt.pokerDeck.pop()!);
      }
      this.resolvePokerShowdown(rt, pk, settings, getPlayer, cb);
      return;
    }

    const n = pk.seats.length;
    let first = (pk.dealerIndex + 1) % n;
    for (let i = 0; i < n; i++) {
      if (!pk.seats[first].folded && !pk.seats[first].allIn) break;
      first = (first + 1) % n;
    }
    pk.activeTurnIndex = first;
    cb.onSfx('tick');
    this.schedulePokerTurn(rt, pk, cb);
  }

  private resolvePokerShowdown(
    rt: SessionRuntime,
    pk: PokerGameState,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    const contenders = pk.seats.filter((s) => !s.folded);

    let bestEval = evaluateBestPokerHand([
      ...(rt.pokerHoleCards.get(contenders[0].playerId) ?? []),
      ...pk.communityCards,
    ]);
    let winners: PokerSeat[] = [contenders[0]];
    contenders[0].handLabel = bestEval.label;

    for (let i = 1; i < contenders.length; i++) {
      const seat = contenders[i];
      const ev = evaluateBestPokerHand([
        ...(rt.pokerHoleCards.get(seat.playerId) ?? []),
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

    this.finishPokerHand(pk, winners, bestEval.label, settings, getPlayer, cb);
  }

  private finishPokerHand(
    pk: PokerGameState,
    winners: PokerSeat[],
    winReason: string,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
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
          cb.onEconomyOutcome(player, outcome, 'tv_table');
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
    rt: SessionRuntime,
    tr: TrucoGameState,
    player: PlayerState,
    payload: Extract<MinigameActionPayload, { game: 'truco' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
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
        playerId: `bot_${rt.session.sessionId}_${botCount + 1}`,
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
      this.startTrucoMatch(rt, tr, settings, getPlayer, cb);
      return;
    }

    if (tr.phase !== 'playing') return;
    const seatIdx = tr.seats.findIndex((s) => s.playerId === player.id);
    if (seatIdx < 0) return;
    const seat = tr.seats[seatIdx];

    this.applyTrucoSeatAction(rt, tr, seatIdx, seat, payload, settings, getPlayer, cb);
  }

  private setTrucoSpeech(seat: { speechBubble: string | null; speechExpiresAt: number }, text: string): void {
    seat.speechBubble = text;
    seat.speechExpiresAt = performance.now() + 2600;
  }

  private startTrucoMatch(
    rt: SessionRuntime,
    tr: TrucoGameState,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    const requiredSeats = tr.mode === '1v1' ? 2 : 4;
    if (tr.seats.length < requiredSeats) {
      cb.onNotify(
        undefined,
        `Faltan jugadores para ${tr.mode} (${tr.seats.length}/${requiredSeats}). Agrega Bots o espera más jugadores.`,
        'info'
      );
      return;
    }

    const paidHumans: PlayerState[] = [];
    for (const s of tr.seats) {
      if (!s.isBot) {
        const p = getPlayer(s.playerId);
        if (!p || p.balance < tr.entryAnte) {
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
    this.dealTrucoHand(rt, tr, cb);
  }

  private dealTrucoHand(
    rt: SessionRuntime,
    tr: TrucoGameState,
    cb: SessionEngineCallbacks
  ): void {
    const deck = createSpanishDeck();
    rt.trucoHands.clear();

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
      rt.trucoHands.set(s.playerId, hand);
      s.cardCount = 3;
      if (!s.isBot) {
        cb.onSendPrivateHand({
          playerId: s.playerId,
          stationId: 'truco',
          sessionId: rt.session.sessionId,
          trucoCards: [...hand],
          envidoScore: calculateEnvidoScore(hand),
        });
      }
    }

    const manoSeat = tr.seats[tr.manoSeatIndex];
    tr.statusMessage = `Nueva mano — Es Mano: ${manoSeat.playerName} (Equipo ${manoSeat.team})`;
    cb.onSfx('confirm');
    if (manoSeat.isBot) {
      rt.trucoBotThinkAt = performance.now() + 900;
    }
    cb.onStateDirty();
  }

  private applyTrucoSeatAction(
    rt: SessionRuntime,
    tr: TrucoGameState,
    seatIdx: number,
    seat: TrucoGameState['seats'][number],
    payload: Extract<MinigameActionPayload, { game: 'truco' }>,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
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
          let bestA = -1;
          let bestB = -1;
          for (const s of tr.seats) {
            const score = calculateEnvidoScore(rt.trucoHands.get(s.playerId) ?? []);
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

        if (this.checkTrucoMatchOver(tr, settings, getPlayer, cb)) return;
        this.scheduleTrucoBotIfNeeded(rt, tr);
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
          this.scheduleTrucoBotIfNeeded(rt, tr);
          cb.onStateDirty();
        } else {
          this.setTrucoSpeech(seat, 'No quiero');
          const ptsAwarded = (targetLvl - 1) as 1 | 2 | 3;
          tr.pendingCall = null;
          this.finishTrucoHand(tr, pending.callerTeam, ptsAwarded, 'Por no querer el canto', settings, getPlayer, cb);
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
        this.scheduleTrucoBotIfNeeded(rt, tr);
        cb.onStateDirty();
        return;
      }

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
        this.scheduleTrucoBotIfNeeded(rt, tr);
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
        this.scheduleTrucoBotIfNeeded(rt, tr);
        cb.onStateDirty();
        return;
      }

      if (
        tr.pendingCall.kind === 'truco' &&
        tr.pendingCall.targetTeam === seat.team &&
        targetLevel === (tr.pendingCall.trucoTargetLevel ?? 2) + 1
      ) {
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
        this.scheduleTrucoBotIfNeeded(rt, tr);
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
      this.finishTrucoHand(tr, oppTeam, pts, `${seat.playerName} se fue al mazo`, settings, getPlayer, cb);
      return;
    }

    if (payload.action === 'play_card') {
      if (tr.pendingCall !== null || tr.turnSeatIndex !== seatIdx) return;
      const hand = rt.trucoHands.get(seat.playerId);
      if (!hand || payload.cardIndex < 0 || payload.cardIndex >= hand.length) return;

      const [played] = hand.splice(payload.cardIndex, 1);
      seat.cardCount = hand.length;

      if (!seat.isBot) {
        cb.onSendPrivateHand({
          playerId: seat.playerId,
          stationId: 'truco',
          sessionId: rt.session.sessionId,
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
        this.scheduleTrucoBotIfNeeded(rt, tr);
        cb.onStateDirty();
        return;
      }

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
          tr,
          handWinner,
          tr.trucoLevel,
          `Equipo ${handWinner} ganó la mano`,
          settings,
          getPlayer,
          cb
        );
        return;
      }

      tr.currentRound = (rIdx + 1) as 0 | 1 | 2;
      if (roundWinner === 'tie' || !roundTopPlayerId) {
        tr.turnSeatIndex = tr.manoSeatIndex;
      } else {
        const leadIdx = tr.seats.findIndex((s) => s.playerId === roundTopPlayerId);
        tr.turnSeatIndex = leadIdx >= 0 ? leadIdx : tr.manoSeatIndex;
      }
      tr.statusMessage = `${rIdx + 1}ª mano: ${roundWinner === 'tie' ? 'Parda' : `Equipo ${roundWinner}`}`;
      this.scheduleTrucoBotIfNeeded(rt, tr);
      cb.onStateDirty();
    }
  }

  private scheduleTrucoBotIfNeeded(rt: SessionRuntime, tr: TrucoGameState): void {
    if (tr.pendingCall) {
      const targetBot = tr.seats.find(
        (s) => s.team === tr.pendingCall?.targetTeam && s.isBot
      );
      if (targetBot) {
        rt.trucoBotThinkAt = performance.now() + 900;
      }
      return;
    }
    const turnSeat = tr.seats[tr.turnSeatIndex];
    if (turnSeat?.isBot) {
      rt.trucoBotThinkAt = performance.now() + 900;
    }
  }

  private finishTrucoHand(
    tr: TrucoGameState,
    winningTeam: TrucoTeam,
    points: number,
    reason: string,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    if (winningTeam === 'A') tr.teamAScore += points;
    else tr.teamBScore += points;

    if (this.checkTrucoMatchOver(tr, settings, getPlayer, cb)) return;

    tr.phase = 'hand_result';
    tr.manoSeatIndex = (tr.manoSeatIndex + 1) % tr.seats.length;
    tr.nextHandAt = performance.now() + 3400;
    tr.statusMessage = `${reason} — +${points} pts para Equipo ${winningTeam}`;
    cb.onSfx('coins');
    cb.onStateDirty();
  }

  private checkTrucoMatchOver(
    tr: TrucoGameState,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): boolean {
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
        cb.onEconomyOutcome(p, outcome, 'tv_table');
      }
    }
    for (const s of humanLosers) {
      const p = getPlayer(s.playerId);
      if (p) {
        const outcome = EconomyManager.resolveWin(p, tr.entryAnte, 0, settings);
        cb.onEconomyOutcome(p, outcome, 'tv_table');
      }
    }

    cb.onSfx('coins');
    cb.onStateDirty();
    return true;
  }

  private runPokerBotTurn(
    rt: SessionRuntime,
    pk: PokerGameState,
    seat: PokerSeat,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    const toCall = Math.max(0, pk.currentBet - seat.roundBet);
    const hole = rt.pokerHoleCards.get(seat.playerId) ?? [];
    const evalNow = evaluateBestPokerHand([...hole, ...pk.communityCards]);
    const highHole = Math.max(...hole.map((c) => (c.rank === 1 ? 14 : c.rank)), 0);

    const roll = Math.random();
    if (toCall === 0) {
      if ((evalNow.category >= 1 || highHole >= 12) && roll < 0.35 && seat.botChips >= pk.bigBlind) {
        this.applyPokerSeatMove(
          rt,
          pk,
          seat,
          { game: 'poker', action: 'raise', amount: pk.currentBet + pk.bigBlind },
          settings,
          getPlayer,
          cb
        );
      } else {
        this.applyPokerSeatMove(rt, pk, seat, { game: 'poker', action: 'check_call' }, settings, getPlayer, cb);
      }
    } else {
      const strongHand = evalNow.category >= 1 || highHole >= 11 || hole[0]?.rank === hole[1]?.rank;
      if (toCall > seat.botChips * 0.45 && !strongHand && roll < 0.75) {
        this.applyPokerSeatMove(rt, pk, seat, { game: 'poker', action: 'fold' }, settings, getPlayer, cb);
      } else if (strongHand && roll < 0.25 && seat.botChips > toCall + pk.bigBlind) {
        this.applyPokerSeatMove(
          rt,
          pk,
          seat,
          { game: 'poker', action: 'raise', amount: pk.currentBet + pk.bigBlind },
          settings,
          getPlayer,
          cb
        );
      } else {
        this.applyPokerSeatMove(rt, pk, seat, { game: 'poker', action: 'check_call' }, settings, getPlayer, cb);
      }
    }
  }

  private runTrucoBotTurn(
    rt: SessionRuntime,
    tr: TrucoGameState,
    nowMs: number,
    settings: RoomSettings,
    getPlayer: (id: string) => PlayerState | undefined,
    cb: SessionEngineCallbacks
  ): void {
    if (tr.pendingCall) {
      const targetIdx = tr.seats.findIndex(
        (s) => s.team === tr.pendingCall?.targetTeam && s.isBot
      );
      if (targetIdx < 0) return;
      const botSeat = tr.seats[targetIdx];
      const hand = rt.trucoHands.get(botSeat.playerId) ?? [];

      if (tr.pendingCall.kind === 'envido') {
        const score = calculateEnvidoScore(hand);
        const accept = score >= 24 || (score >= 20 && Math.random() < 0.45);
        this.applyTrucoSeatAction(
          rt,
          tr,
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
          rt,
          tr,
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
    const hand = rt.trucoHands.get(seat.playerId) ?? [];
    if (hand.length === 0) return;

    if (
      tr.currentRound === 0 &&
      !tr.envidoResolved &&
      tr.trucoLevel === 1 &&
      calculateEnvidoScore(hand) >= 27 &&
      Math.random() < 0.7
    ) {
      this.applyTrucoSeatAction(
        rt,
        tr,
        turnIdx,
        seat,
        { game: 'truco', action: 'call_envido', kind: 'envido' },
        settings,
        getPlayer,
        cb
      );
      return;
    }

    const maxPower = Math.max(...hand.map((c) => getTrucoPower(c)));
    if (tr.trucoLevel === 1 && maxPower >= 11 && Math.random() < 0.4) {
      this.applyTrucoSeatAction(
        rt,
        tr,
        turnIdx,
        seat,
        { game: 'truco', action: 'call_truco', kind: 'truco' },
        settings,
        getPlayer,
        cb
      );
      return;
    }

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

    rt.trucoBotThinkAt = nowMs + 900;
    this.applyTrucoSeatAction(
      rt,
      tr,
      turnIdx,
      seat,
      { game: 'truco', action: 'play_card', cardIndex: pickIdx },
      settings,
      getPlayer,
      cb
    );
  }

  // ==================== 60 FPS PARALLEL TICK ====================
  tick(
    nowMs: number,
    dtSec: number,
    getPlayer: (id: string) => PlayerState | undefined,
    settings: RoomSettings,
    cb: SessionEngineCallbacks
  ): void {
    for (const rt of this.sessions.values()) {
      const d = rt.session.data;

      if (d.gameType === 'slots') {
        const sl = d.state;
        if (sl.phase === 'spinning') {
          const elapsed = nowMs - sl.spinStartedAt;
          let changed = false;

          if (!sl.reelStopped[0] && elapsed >= 850) {
            sl.reelStopped[0] = true;
            sl.reels[0] = sl.targetReels[0];
            cb.onSfx('tick');
            changed = true;
          }
          if (!sl.reelStopped[1] && elapsed >= 1450) {
            sl.reelStopped[1] = true;
            sl.reels[1] = sl.targetReels[1];
            cb.onSfx('tick');
            changed = true;
          }
          if (!sl.reelStopped[2] && elapsed >= 2050) {
            sl.reelStopped[2] = true;
            sl.reels[2] = sl.targetReels[2];
            sl.phase = 'result';

            const payout = evaluateSlotsPayout(sl.targetReels, sl.betAmount);
            sl.lastPayout = payout;
            sl.lastMessage =
              payout > 0
                ? `¡PREMIO! Ganaste $${payout.toLocaleString()}`
                : 'Sin combinación ganadora. ¡Intenta de nuevo!';

            const player = sl.activePlayerId ? getPlayer(sl.activePlayerId) : undefined;
            if (player) {
              const outcome = EconomyManager.resolveWin(player, sl.betAmount, payout, settings);
              cb.onEconomyOutcome(player, outcome, 'mobile_arcade');
            }
            cb.onSfx(payout > 0 ? 'coins' : 'cancel');
            changed = true;
          } else {
            const spinStep = Math.floor(elapsed / 90);
            for (let i = 0; i < 3; i++) {
              if (!sl.reelStopped[i]) {
                sl.reels[i] = SLOT_SYMBOLS[(spinStep + i * 2) % SLOT_SYMBOLS.length];
              }
            }
          }
          if (changed) cb.onStateDirty();
        }
      } else if (d.gameType === 'blackjack') {
        const bj = d.state;
        if (bj.phase === 'betting' && bj.betTimerEndsAt) {
          if (nowMs >= bj.betTimerEndsAt) {
            this.dealBlackjackHand(rt, bj, cb);
            cb.onStateDirty();
          }
        } else if (bj.phase === 'dealer_turn') {
          if (nowMs - rt.bjLastDealerStepAt >= 700) {
            rt.bjLastDealerStepAt = nowMs;
            const evalDealer = evaluateBlackjackHand(bj.dealerCards);
            if (evalDealer.total < 17) {
              if (bj.deck.length < 2) bj.deck = createShuffledDeck();
              bj.dealerCards.push(bj.deck.pop()!);
              cb.onSfx('tick');
              cb.onStateDirty();
            } else {
              this.resolveBlackjackPayout(bj, getPlayer, settings, cb);
            }
          }
        } else if (bj.phase === 'payout' && bj.payoutTimerEndsAt) {
          if (nowMs >= bj.payoutTimerEndsAt) {
            this.resetBlackjackForNextHand(bj);
            cb.onStateDirty();
          }
        }
      } else if (d.gameType === 'roulette') {
        const r = d.state;
        if (r.phase === 'betting' && r.betTimerEndsAt) {
          if (nowMs >= r.betTimerEndsAt) {
            if (r.bets.length > 0) this.startRouletteSpin(r, cb);
            else r.betTimerEndsAt = null;
          }
        } else if (r.phase === 'spinning') {
          if (nowMs - r.spinStartedAt >= r.spinDurationMs) {
            this.finishRouletteSpin(r, getPlayer, settings, cb);
          }
        } else if (r.phase === 'result') {
          if (nowMs - r.spinStartedAt >= 4500) {
            r.phase = 'betting';
            r.bets = [];
            r.readyPlayerIds = [];
            r.winningNumber = null;
            r.statusMessage = 'Nueva ronda — ¡Hagan sus apuestas!';
            cb.onStateDirty();
          }
        }
      } else if (d.gameType === 'horse_racing') {
        const hr = d.state;
        if (hr.phase === 'betting' && hr.betTimerEndsAt) {
          if (nowMs >= hr.betTimerEndsAt) {
            if (hr.bets.length > 0) this.startHorseRace(rt, hr, cb);
            else hr.betTimerEndsAt = null;
          }
        } else if (hr.phase === 'racing') {
          if (nowMs - rt.horseLastSurgeAt >= 420) {
            rt.horseLastSurgeAt = nowMs;
            for (let i = 0; i < 5; i++) {
              const horseOdds = RACING_HORSES[i].odds;
              const base = 17 - horseOdds * 0.45;
              const burst = (Math.random() - 0.35) * (9 + horseOdds * 0.65);
              hr.speeds[i] = Math.max(7, base + burst);
            }
          }

          let finishedHorseId: number | null = null;
          for (let i = 0; i < 5; i++) {
            hr.progress[i] = Math.min(100, hr.progress[i] + hr.speeds[i] * dtSec);
            if (hr.progress[i] >= 100 && finishedHorseId === null) {
              finishedHorseId = RACING_HORSES[i].id;
            }
          }

          if (finishedHorseId !== null) {
            const winHorse = RACING_HORSES.find((h) => h.id === finishedHorseId)!;
            hr.phase = 'result';
            hr.winnerHorseId = finishedHorseId;
            hr.resultTimerEndsAt = nowMs + 4800;
            hr.statusMessage = `¡Ganó #${winHorse.id} ${winHorse.name} (x${winHorse.odds})!`;

            for (const bet of hr.bets) {
              const player = getPlayer(bet.playerId);
              if (player) {
                const payout = bet.horseId === finishedHorseId ? bet.amount * winHorse.odds : 0;
                const outcome = EconomyManager.resolveWin(player, bet.amount, payout, settings);
                cb.onEconomyOutcome(player, outcome, 'tv_table');
              }
            }
            cb.onSfx('coins');
            cb.onStateDirty();
          }
        } else if (hr.phase === 'result' && hr.resultTimerEndsAt) {
          if (nowMs >= hr.resultTimerEndsAt) {
            rt.session.data = {
              gameType: 'horse_racing',
              state: {
                ...this.createInitialHorseRacing(),
                statusMessage: 'Nueva carrera — ¡Elige tu caballo!',
              },
            };
            cb.onStateDirty();
          }
        }
      } else if (d.gameType === 'poker') {
        const pk = d.state;
        if (pk.phase !== 'waiting' && pk.phase !== 'showdown') {
          const activeSeat = pk.seats[pk.activeTurnIndex];
          if (activeSeat) {
            if (activeSeat.isBot && nowMs >= rt.pokerBotThinkAt) {
              this.runPokerBotTurn(rt, pk, activeSeat, settings, getPlayer, cb);
            } else if (!activeSeat.isBot && pk.turnEndsAt && nowMs >= pk.turnEndsAt) {
              const toCall = Math.max(0, pk.currentBet - activeSeat.roundBet);
              this.applyPokerSeatMove(
                rt,
                pk,
                activeSeat,
                { game: 'poker', action: toCall === 0 ? 'check_call' : 'fold' },
                settings,
                getPlayer,
                cb
              );
            }
          }
        } else if (pk.phase === 'showdown' && pk.nextHandAt && nowMs >= pk.nextHandAt) {
          pk.phase = 'waiting';
          pk.nextHandAt = null;
          pk.communityCards = [];
          pk.pot = 0;
          pk.statusMessage = 'Listo para repartir la siguiente mano';
          for (const s of pk.seats) {
            s.hasCards = false;
            s.revealedCards = [];
            s.lastAction = '';
            s.handLabel = '';
            s.isWinner = false;
            s.wonAmount = 0;
          }
          cb.onStateDirty();
        }
      } else if (d.gameType === 'truco') {
        const tr = d.state;
        if (tr.phase === 'playing') {
          const pendingBot = tr.pendingCall
            ? tr.seats.some((s) => s.team === tr.pendingCall?.targetTeam && s.isBot)
            : false;
          const turnBot = !tr.pendingCall && tr.seats[tr.turnSeatIndex]?.isBot;
          if ((pendingBot || turnBot) && nowMs >= rt.trucoBotThinkAt) {
            this.runTrucoBotTurn(rt, tr, nowMs, settings, getPlayer, cb);
          }
        } else if (tr.phase === 'hand_result' && tr.nextHandAt && nowMs >= tr.nextHandAt) {
          this.dealTrucoHand(rt, tr, cb);
        }
      }
    }
  }
}
