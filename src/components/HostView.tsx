import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Check,
  Coins,
  Copy,
  ExternalLink,
  FlaskConical,
  LayoutGrid,
  LogOut,
  Maximize2,
  Minimize2,
  QrCode,
  RotateCcw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { retroSfx } from '../audio/retroSfx';
import { EconomyManager, EconomyOutcome } from '../game/EconomyManager';
import { findNearbyStation, LOGICAL_WIDTH, resolveMovementCollision, TILE_SIZE } from '../game/casinoMap';
import { GameRegistry, getStationDisplayMode } from '../game/GameRegistry';
import { SessionEngineCallbacks, SessionManager } from '../game/SessionManager';
import { useFullscreen } from '../hooks/useFullscreen';
import { HostRealtimeServer } from '../net/RealtimeBridge';
import {
  buildRoomInviteUrl,
  getCustomPublicUrl,
  getUrlMode,
  saveCustomPublicUrl,
  setUrlMode,
  UrlMode,
} from '../net/shareUrl';
import {
  ClientToHostMessage,
  CoinParticle,
  Direction,
  GuardEscortState,
  PlayerState,
  PlayerSyncSnapshot,
  RoomSettings,
} from '../types/casino';
import {
  GameDisplayMode,
  GameSession,
  MinigameActionPayload,
  PlayingCard,
  SpanishCard,
} from '../types/minigames';
import { CasinoCanvas } from './CasinoCanvas';
import { SpritePreview } from './SpritePreview';
import { BlackjackControllerView, BlackjackHostView } from './minigames/BlackjackGameView';
import { HiLoControllerView, HiLoHostView } from './minigames/HiLoGameView';
import { HorseRacingControllerView, HorseRacingHostView } from './minigames/HorseRacingGameView';
import { PokerControllerView, PokerHostView } from './minigames/PokerGameView';
import { RouletteControllerView, RouletteHostView } from './minigames/RouletteGameView';
import { SlotsControllerView, SlotsHostView } from './minigames/SlotsGameView';
import { TrucoControllerView, TrucoHostView } from './minigames/TrucoGameView';
import { FitToBox } from './FitToBox';

interface HostViewProps {
  mode: 'solo' | 'host';
  roomSettings: RoomSettings;
  soloProfile: { name: string; colorId: string };
  onExitToStart: () => void;
}

const WALK_SPEED = 96; // logical px/sec

function getDominantDirection(vx: number, vy: number, fallback: Direction): Direction {
  if (Math.abs(vx) < 0.12 && Math.abs(vy) < 0.12) return fallback;
  if (Math.abs(vx) > Math.abs(vy)) {
    return vx > 0 ? 'right' : 'left';
  }
  return vy > 0 ? 'down' : 'up';
}

function toSnapshot(p: PlayerState): PlayerSyncSnapshot {
  return {
    id: p.id,
    name: p.name,
    colorId: p.colorId,
    balance: p.balance,
    debt: p.debt,
    roundsWithoutPayment: p.roundsWithoutPayment,
    status: p.status,
    totalWins: p.totalWins,
    totalLoansTaken: p.totalLoansTaken,
    nearbyStationId: p.nearbyStationId,
    activeStationId: p.activeStationId,
    currentSessionId: p.currentSessionId,
  };
}

export function HostView({ mode, roomSettings, soloProfile, onExitToStart }: HostViewProps) {
  const isSolo = mode === 'solo';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playersRef = useRef<Map<string, PlayerState>>(new Map());
  const guardsRef = useRef<GuardEscortState[]>([]);
  const particlesRef = useRef<CoinParticle[]>([]);
  const sessionManagerRef = useRef<SessionManager>(new SessionManager());
  const gamesDirtyRef = useRef(false);
  const serverRef = useRef<HostRealtimeServer | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const [leaderboard, setLeaderboard] = useState<PlayerSyncSnapshot[]>([]);
  // Apuesta elegida en el modo 1 Jugador para Slots (compartida entre botones y tecla Espacio)
  const [soloSlotsBet, setSoloSlotsBet] = useState(50);
  const soloSlotsBetRef = useRef(50);
  useEffect(() => {
    soloSlotsBetRef.current = soloSlotsBet;
  }, [soloSlotsBet]);
  const [sessionsSnapshot, setSessionsSnapshot] = useState<Record<string, GameSession>>({});
  const [focusedSessionId, setFocusedSessionId] = useState<string | null>(null);
  const [showSoloCashier, setShowSoloCashier] = useState(false);
  const [soloBanner, setSoloBanner] = useState<{ text: string; tone: 'info' | 'gold' | 'alert' } | null>(null);
  const [soloPrivatePoker, setSoloPrivatePoker] = useState<PlayingCard[]>([]);
  const [soloPrivateTruco, setSoloPrivateTruco] = useState<{ cards: SpanishCard[]; envido: number }>({
    cards: [],
    envido: 0,
  });
  const [winnerId, setWinnerId] = useState<string | null>(null);

  const [showQrModal, setShowQrModal] = useState(false);
  const [showTestPanel, setShowTestPanel] = useState(false);
  const [testTargetPlayerId, setTestTargetPlayerId] = useState<string>('');
  const [testFeedback, setTestFeedback] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const { isFullscreen, toggleFullscreen } = useFullscreen({ targetRef: containerRef });
  const [muted, setMuted] = useState(false);

  const [urlMode, setUrlModeState] = useState<UrlMode>(() => getUrlMode());
  const [customPublicUrlInput, setCustomPublicUrlInput] = useState(() => getCustomPublicUrl());
  const [showUrlSettings, setShowUrlSettings] = useState(false);

  const joinUrl = useMemo(() => {
    return buildRoomInviteUrl(roomSettings.roomCode);
  }, [roomSettings.roomCode, urlMode, customPublicUrlInput]);

  const spawnCoinBurst = useCallback((x: number, y: number, label?: string, colorHex?: string) => {
    const count = 9;
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const speed = 28 + Math.random() * 44;
      particlesRef.current.push({
        id: `c_${Date.now()}_${i}_${Math.random()}`,
        x: x + (Math.random() - 0.5) * 8,
        y: y - 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        life: 0.9 + Math.random() * 0.35,
        maxLife: 1.25,
      });
    }
    if (label) {
      particlesRef.current.push({
        id: `lbl_${Date.now()}_${Math.random()}`,
        x: x - 14,
        y: y - 30,
        vx: 0,
        vy: -22,
        life: 1.5,
        maxLife: 1.5,
        label,
        colorHex,
      });
    }
  }, []);

  const triggerGuardExpulsion = useCallback((player: PlayerState) => {
    if (player.isBeingEscorted || player.hasLeftFloor) return;
    sessionManagerRef.current.exitSession(player);
    GameRegistry.removePlayerFromAll(player.id);
    player.activeStationId = null;
    player.currentSessionId = null;
    player.nearbyStationId = null;
    player.vx = 0;
    player.vy = 0;
    player.isMoving = false;
    player.isBeingEscorted = true;

    setShowSoloCashier(false);

    guardsRef.current.push({
      id: `guard_${player.id}_${Date.now()}`,
      targetPlayerId: player.id,
      x: 21.5 * TILE_SIZE,
      y: 24.4 * TILE_SIZE,
      dir: 'up',
      walkFrame: 0,
      phase: 'approaching',
      dialogueTimer: 1.35,
      speechText: '¡Crédito agotado! A la salida.',
    });

    retroSfx.playBusted();
  }, []);

  const syncReactSnapshots = useCallback(() => {
    const snapshots: PlayerSyncSnapshot[] = Array.from(playersRef.current.values())
      .map(toSnapshot)
      .sort((a, b) => {
        if (a.status === 'eliminated' && b.status !== 'eliminated') return 1;
        if (b.status === 'eliminated' && a.status !== 'eliminated') return -1;
        return b.balance - b.debt - (a.balance - a.debt);
      });

    const nextSessions = sessionManagerRef.current.getSessionsSnapshot();
    setLeaderboard(snapshots);
    setSessionsSnapshot(nextSessions);
    setFocusedSessionId((prev) => (prev && nextSessions[prev] ? prev : null));

    setTestTargetPlayerId((prev) => {
      if (prev && playersRef.current.has(prev)) return prev;
      return snapshots[0]?.id ?? '';
    });
  }, []);

  const broadcastStateSync = useCallback(
    (notification?: { targetPlayerId?: string; text: string; tone: 'info' | 'gold' | 'alert' }) => {
      if (!serverRef.current) return;
      const players = Array.from(playersRef.current.values()).map(toSnapshot);
      serverRef.current.broadcast({
        type: 'STATE_SYNC',
        roomCode: roomSettings.roomCode,
        settings: roomSettings,
        players,
        stationOccupants: GameRegistry.getAllOccupantsSnapshot(),
        activeSessions: sessionManagerRef.current.getSessionsSnapshot(),
        notification,
      });
    },
    [roomSettings]
  );

  const notifyPlayer = useCallback(
    (playerId: string | undefined, text: string, tone: 'info' | 'gold' | 'alert') => {
      if (isSolo) {
        setSoloBanner({ text, tone });
      } else {
        broadcastStateSync({ targetPlayerId: playerId, text, tone });
      }
    },
    [isSolo, broadcastStateSync]
  );

  const handleEconomyOutcomeForPlayer = useCallback(
    (player: PlayerState, outcome: EconomyOutcome, displayMode: GameDisplayMode = 'tv_table') => {
      if (outcome.coinAmount > 0) {
        spawnCoinBurst(
          player.x,
          player.y,
          `+$${outcome.coinAmount}`,
          displayMode === 'mobile_arcade' ? '#34D399' : '#FACC15'
        );
      }
      if (outcome.wonGame) {
        setWinnerId(player.id);
        setShowSoloCashier(false);
        setFocusedSessionId(null);
        retroSfx.playVictoryFanfare();
      } else if (outcome.eliminated) {
        triggerGuardExpulsion(player);
      }
      notifyPlayer(player.id, outcome.notification, outcome.tone);
      gamesDirtyRef.current = true;
    },
    [spawnCoinBurst, triggerGuardExpulsion, notifyPlayer]
  );

  const sessionCallbacks = useMemo<SessionEngineCallbacks>(
    () => ({
      onEconomyOutcome: (player, outcome, displayMode) => {
        handleEconomyOutcomeForPlayer(player, outcome, displayMode);
      },
      onNotify: (pid, text, tone) => {
        notifyPlayer(pid, text, tone);
      },
      onSendPrivateHand: (push) => {
        if (isSolo || push.playerId === 'solo-local-player') {
          if (push.stationId === 'poker') {
            setSoloPrivatePoker(push.pokerCards ?? []);
          } else {
            setSoloPrivateTruco({
              cards: push.trucoCards ?? [],
              envido: push.envidoScore ?? 0,
            });
          }
          return;
        }
        serverRef.current?.sendToPlayer(push.playerId, {
          type: 'PRIVATE_HAND',
          stationId: push.stationId,
          sessionId: push.sessionId,
          pokerCards: push.pokerCards,
          trucoCards: push.trucoCards,
          envidoScore: push.envidoScore,
        });
      },
      onSfx: (kind) => {
        if (kind === 'confirm') retroSfx.playConfirm();
        else if (kind === 'cancel') retroSfx.playLose();
        else if (kind === 'coins') {
          retroSfx.playCoins();
          retroSfx.playWin(500);
        } else if (kind === 'tick') retroSfx.playRouletteSpin();
        else if (kind === 'bet') retroSfx.playChipBet();
        else if (kind === 'flip') retroSfx.playCardFlip();
        else if (kind === 'spin') retroSfx.playSlotSpin();
        else if (kind === 'stop') retroSfx.playSlotStop();
        else if (kind === 'truco') retroSfx.playTrucoCall();
        else if (kind === 'horse') retroSfx.playHorseRaceStart();
        else if (kind === 'loan') retroSfx.playLoanCash();
        else retroSfx.playUiClick();
      },
      onStateDirty: () => {
        gamesDirtyRef.current = true;
      },
    }),
    [handleEconomyOutcomeForPlayer, notifyPlayer, isSolo]
  );

  const handlePlayerLoan = useCallback(
    (playerId: string, amount: number) => {
      const player = playersRef.current.get(playerId);
      if (!player) return;
      const res = EconomyManager.requestLoan(player, amount, roomSettings);
      if (res.ok) {
        retroSfx.playCoins();
        spawnCoinBurst(player.x, player.y, `+$${res.granted}`, '#FACC15');
      } else {
        retroSfx.playCancel();
      }
      syncReactSnapshots();
      notifyPlayer(playerId, res.notification, res.tone);
    },
    [roomSettings, spawnCoinBurst, syncReactSnapshots, notifyPlayer]
  );

  const handlePlayerPayDebt = useCallback(
    (playerId: string, amount: number) => {
      const player = playersRef.current.get(playerId);
      if (!player) return;
      const res = EconomyManager.payDebt(player, amount, roomSettings);
      if (res.ok) {
        retroSfx.playConfirm();
        if (res.wonGame) {
          setWinnerId(player.id);
          setShowSoloCashier(false);
          retroSfx.playVictoryFanfare();
        }
      } else {
        retroSfx.playCancel();
      }
      syncReactSnapshots();
      notifyPlayer(playerId, res.notification, res.tone);
    },
    [roomSettings, syncReactSnapshots, notifyPlayer]
  );

  const handlePlayerAction = useCallback(
    (playerId: string, button: 'A' | 'B') => {
      const player = playersRef.current.get(playerId);
      if (!player || player.status !== 'active') return;

      if (button === 'A') {
        if (player.activeStationId) {
          if (player.activeStationId === 'cashier' && isSolo) {
            setShowSoloCashier(true);
          }
          return;
        }
        if (player.nearbyStationId) {
          const stationId = player.nearbyStationId;
          const entered = GameRegistry.onEnterStation(playerId, stationId);
          if (entered) {
            player.activeStationId = stationId;
            player.vx = 0;
            player.vy = 0;
            player.isMoving = false;
            retroSfx.playConfirm();

            if (stationId === 'cashier') {
              player.currentSessionId = null;
              if (isSolo) {
                setShowSoloCashier(true);
              } else {
                broadcastStateSync({
                  targetPlayerId: playerId,
                  text: 'Ventanilla de Préstamos abierta en tu celular.',
                  tone: 'gold',
                });
              }
              syncReactSnapshots();
            } else {
              sessionManagerRef.current.enterStation(player, stationId, sessionCallbacks);
              const station = GameRegistry.getStation(stationId);
              syncReactSnapshots();
              if (!isSolo) {
                broadcastStateSync({
                  targetPlayerId: playerId,
                  text: `Entraste a ${station?.name ?? 'la mesa'}`,
                  tone: 'gold',
                });
              }
            }
          } else {
            notifyPlayer(playerId, 'La mesa está llena en este momento.', 'alert');
          }
        }
      } else if (button === 'B') {
        if (player.activeStationId || player.currentSessionId) {
          const exitedStation = player.activeStationId ?? (player.currentSessionId ? sessionManagerRef.current.getSession(player.currentSessionId)?.stationId : null);

          sessionManagerRef.current.exitSession(player);
          if (exitedStation) {
            GameRegistry.onExitStation(playerId, exitedStation);
          }
          GameRegistry.removePlayerFromAll(playerId);
          player.activeStationId = null;
          player.currentSessionId = null;
          player.vx = 0;
          player.vy = 0;
          player.isMoving = false;

          // Free position check: make sure player is not inside a station collider
          const safePos = resolveMovementCollision(player.x, player.y, player.x, player.y + 16, 6);
          player.x = safePos.x;
          player.y = safePos.y;

          retroSfx.playCancel();
          if (isSolo) {
            setShowSoloCashier(false);
            setSoloPrivatePoker([]);
            setSoloPrivateTruco({ cards: [], envido: 0 });
          }

          syncReactSnapshots();
          if (!isSolo) {
            broadcastStateSync({
              targetPlayerId: playerId,
              text: 'Volviste al lobby del casino',
              tone: 'info',
            });
          }
        }
      }
    },
    [isSolo, broadcastStateSync, notifyPlayer, syncReactSnapshots, sessionCallbacks]
  );

  const dispatchGameAction = useCallback(
    (playerId: string, payload: MinigameActionPayload) => {
      const player = playersRef.current.get(playerId);
      if (!player) return;
      sessionManagerRef.current.handleAction(
        player,
        payload,
        roomSettings,
        (id) => playersRef.current.get(id),
        sessionCallbacks
      );
      syncReactSnapshots();
      if (!isSolo) {
        broadcastStateSync();
      }
    },
    [roomSettings, sessionCallbacks, syncReactSnapshots, isSolo, broadcastStateSync]
  );

  const handleRunEconomyTest = (action: 'win1000' | 'loss1500' | 'retention') => {
    const player = playersRef.current.get(testTargetPlayerId);
    if (!player) {
      setTestFeedback('Selecciona un jugador conectado.');
      return;
    }
    if (player.status !== 'active') {
      setTestFeedback(
        `${player.name} está ${player.status === 'eliminated' ? 'expulsado' : 'ganador'}. Inicia Nueva Partida para reiniciar.`
      );
      return;
    }

    let outcome: EconomyOutcome;
    if (action === 'win1000') {
      outcome = EconomyManager.applyWin(player, 1000, roomSettings);
      if (outcome.coinAmount > 0) {
        spawnCoinBurst(player.x, player.y, `+$${outcome.coinAmount}`, '#FACC15');
        retroSfx.playCoins();
      }
    } else if (action === 'loss1500') {
      outcome = EconomyManager.applyLoss(player, 1500, roomSettings);
      retroSfx.playCancel();
    } else {
      outcome = EconomyManager.applyRetention(player, roomSettings);
      retroSfx.playButtonClick();
    }

    if (outcome.wonGame) {
      setWinnerId(player.id);
      retroSfx.playVictoryFanfare();
    } else if (outcome.eliminated) {
      triggerGuardExpulsion(player);
    }

    setTestFeedback(`${player.name}: ${outcome.notification}`);
    syncReactSnapshots();
    notifyPlayer(player.id, outcome.notification, outcome.tone);
  };

  const handleNewGame = () => {
    GameRegistry.clearAllOccupants();
    sessionManagerRef.current.resetAll();
    guardsRef.current = [];
    particlesRef.current = [];
    setWinnerId(null);
    setFocusedSessionId(null);
    setShowSoloCashier(false);
    setSoloBanner(null);
    setSoloPrivatePoker([]);
    setSoloPrivateTruco({ cards: [], envido: 0 });
    setTestFeedback('Nueva partida iniciada.');

    let idx = 0;
    for (const p of playersRef.current.values()) {
      const offsetX = ((idx % 5) - 2) * 18;
      const offsetY = Math.floor(idx / 5) * -16;
      p.x = Math.max(
        TILE_SIZE * 2,
        Math.min(LOGICAL_WIDTH - TILE_SIZE * 2, 21.5 * TILE_SIZE + offsetX)
      );
      p.y = 22 * TILE_SIZE + offsetY;
      p.vx = 0;
      p.vy = 0;
      p.dir = 'up';
      p.walkFrame = 0;
      p.isMoving = false;
      p.balance = roomSettings.startingMoney;
      p.debt = 0;
      p.roundsWithoutPayment = 0;
      p.status = 'active';
      p.totalWins = 0;
      p.totalLoansTaken = 0;
      p.isBeingEscorted = false;
      p.hasLeftFloor = false;
      p.nearbyStationId = null;
      p.activeStationId = null;
      p.currentSessionId = null;
      idx++;
    }

    retroSfx.playConfirm();
    syncReactSnapshots();
    if (!isSolo) {
      broadcastStateSync({
        text: '¡Nueva partida iniciada! Saldos reiniciados.',
        tone: 'gold',
      });
    }
  };

  // Initialize Players (Solo or Host Server)
  useEffect(() => {
    GameRegistry.clearAllOccupants();
    sessionManagerRef.current.resetAll();
    playersRef.current.clear();
    guardsRef.current = [];
    particlesRef.current = [];

    if (isSolo) {
      const soloId = 'solo-local-player';
      playersRef.current.set(soloId, {
        id: soloId,
        name: soloProfile.name.trim() || 'Jugador 1',
        colorId: soloProfile.colorId,
        x: 21.5 * TILE_SIZE,
        y: 22 * TILE_SIZE,
        vx: 0,
        vy: 0,
        dir: 'up',
        walkFrame: 0,
        isMoving: false,
        balance: roomSettings.startingMoney,
        debt: 0,
        roundsWithoutPayment: 0,
        status: 'active',
        totalWins: 0,
        totalLoansTaken: 0,
        isBeingEscorted: false,
        hasLeftFloor: false,
        nearbyStationId: null,
        activeStationId: null,
        currentSessionId: null,
        isLocal: true,
        lastActiveAt: Date.now(),
      });
      syncReactSnapshots();
      return () => {
        GameRegistry.clearAllOccupants();
      };
    }

    const server = new HostRealtimeServer(roomSettings.roomCode, {
      onClientMessage: (msg: ClientToHostMessage) => {
        if (msg.type === 'JOIN') {
          const existing = playersRef.current.get(msg.playerId);
          if (existing) {
            existing.name = msg.name.trim().slice(0, 14) || existing.name;
            existing.colorId = msg.colorId || existing.colorId;
            existing.lastActiveAt = Date.now();

            // Self-heal stale session / station references
            if (existing.currentSessionId && !sessionManagerRef.current.getSession(existing.currentSessionId)) {
              existing.currentSessionId = null;
              existing.activeStationId = null;
              GameRegistry.removePlayerFromAll(existing.id);
            }
            if (existing.activeStationId && existing.activeStationId !== 'cashier' && !existing.currentSessionId) {
              existing.activeStationId = null;
              GameRegistry.removePlayerFromAll(existing.id);
            }
            if (existing.status !== 'eliminated') {
              existing.isBeingEscorted = false;
              existing.hasLeftFloor = false;
            }
            existing.vx = 0;
            existing.vy = 0;
            existing.isMoving = false;
          } else {
            const count = playersRef.current.size;
            const offsetX = ((count % 4) - 1.5) * 16;
            const offsetY = (Math.floor(count / 4) % 3) * 10;
            playersRef.current.set(msg.playerId, {
              id: msg.playerId,
              name: msg.name.trim().slice(0, 14) || `Jugador ${count + 1}`,
              colorId: msg.colorId,
              x: 21.5 * TILE_SIZE + offsetX,
              y: 22 * TILE_SIZE + offsetY,
              vx: 0,
              vy: 0,
              dir: 'up',
              walkFrame: 0,
              isMoving: false,
              balance: roomSettings.startingMoney,
              debt: 0,
              roundsWithoutPayment: 0,
              status: 'active',
              totalWins: 0,
              totalLoansTaken: 0,
              isBeingEscorted: false,
              hasLeftFloor: false,
              nearbyStationId: null,
              activeStationId: null,
              currentSessionId: null,
              lastActiveAt: Date.now(),
            });
            retroSfx.playPlayerJoin();
          }

          const joinedPlayer = playersRef.current.get(msg.playerId)!;
          server.sendToPlayer(msg.playerId, {
            type: 'WELCOME',
            roomCode: roomSettings.roomCode,
            settings: roomSettings,
            player: toSnapshot(joinedPlayer),
            activeSessions: sessionManagerRef.current.getSessionsSnapshot(),
          });
          if (
            joinedPlayer.currentSessionId &&
            (joinedPlayer.activeStationId === 'poker' || joinedPlayer.activeStationId === 'truco')
          ) {
            const priv = sessionManagerRef.current.getPrivateHandForPlayer(
              joinedPlayer.id,
              joinedPlayer.currentSessionId
            );
            server.sendToPlayer(joinedPlayer.id, {
              type: 'PRIVATE_HAND',
              stationId: joinedPlayer.activeStationId,
              sessionId: joinedPlayer.currentSessionId,
              pokerCards: priv.pokerCards,
              trucoCards: priv.trucoCards,
              envidoScore: priv.envidoScore,
            });
          }
          syncReactSnapshots();
          broadcastStateSync({
            targetPlayerId: msg.playerId,
            text: '¡Bienvenido al Royal Pixel Casino!',
            tone: 'gold',
          });
        } else if (msg.type === 'INPUT') {
          const p = playersRef.current.get(msg.playerId);
          if (!p) return;
          p.lastActiveAt = Date.now();

          // Self-heal stale session/station refs so player is never stuck
          if (p.currentSessionId && !sessionManagerRef.current.getSession(p.currentSessionId)) {
            p.currentSessionId = null;
          }
          if (p.activeStationId && p.activeStationId !== 'cashier' && !p.currentSessionId) {
            p.activeStationId = null;
            GameRegistry.removePlayerFromAll(p.id);
          }

          if (p.currentSessionId || p.activeStationId || p.status !== 'active' || p.isBeingEscorted || p.hasLeftFloor) {
            p.vx = 0;
            p.vy = 0;
            return;
          }
          p.vx = Math.max(-1, Math.min(1, msg.vx));
          p.vy = Math.max(-1, Math.min(1, msg.vy));
        } else if (msg.type === 'ACTION') {
          handlePlayerAction(msg.playerId, msg.button);
        } else if (msg.type === 'GAME_ACTION') {
          dispatchGameAction(msg.playerId, msg.payload);
        } else if (msg.type === 'REQUEST_LOAN') {
          handlePlayerLoan(msg.playerId, msg.amount);
        } else if (msg.type === 'PAY_DEBT') {
          handlePlayerPayDebt(msg.playerId, msg.amount);
        } else if (msg.type === 'OPEN_CASHIER') {
          const p = playersRef.current.get(msg.playerId);
          if (p && p.status === 'active' && !p.activeStationId) {
            GameRegistry.onEnterStation(p.id, 'cashier');
            p.activeStationId = 'cashier';
            p.currentSessionId = null;
            p.vx = 0;
            p.vy = 0;
            p.isMoving = false;
            retroSfx.playConfirm();
            syncReactSnapshots();
            broadcastStateSync({
              targetPlayerId: p.id,
              text: 'Ventanilla de Préstamos abierta.',
              tone: 'gold',
            });
          }
        } else if (msg.type === 'PING') {
          server.sendToPlayer(msg.playerId, { type: 'PONG', ts: msg.ts });
        } else if (msg.type === 'LEAVE') {
          const leaving = playersRef.current.get(msg.playerId);
          if (leaving) {
            sessionManagerRef.current.exitSession(leaving);
            GameRegistry.removePlayerFromAll(msg.playerId);
            playersRef.current.delete(msg.playerId);
            syncReactSnapshots();
            broadcastStateSync();
          }
        }
      },
    });

    serverRef.current = server;

    return () => {
      server.destroy();
      serverRef.current = null;
      GameRegistry.clearAllOccupants();
    };
  }, [
    isSolo,
    roomSettings,
    soloProfile.colorId,
    soloProfile.name,
    syncReactSnapshots,
    broadcastStateSync,
    handlePlayerAction,
    dispatchGameAction,
    handlePlayerLoan,
    handlePlayerPayDebt,
  ]);

  // Keyboard listener for 1-Player PC mode
  useEffect(() => {
    const isTextField = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      if (!el || !el.tagName) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (isSolo && isTextField(e.target)) return;

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        if (isSolo) e.preventDefault();
      }

      if (isSolo) {
        keysRef.current.add(key);
        const solo = playersRef.current.get('solo-local-player');

        if (key === ' ' || key === 'enter') {
          // Evita que mantener la tecla pulsada (auto-repetición) entre a la mesa y gire
          // los rodillos al instante (gastando la apuesta sin querer).
          if (e.repeat) {
            e.preventDefault();
            return;
          }
          // Si el foco está en un botón, impide que el navegador lo "clickee" además
          // de ejecutar la acción global (doble giro / doble acción).
          if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') e.preventDefault();

          const activeSession = solo?.currentSessionId
            ? sessionManagerRef.current.getSession(solo.currentSessionId)
            : undefined;
          if (activeSession?.data.gameType === 'slots') {
            if (activeSession.data.state.phase !== 'spinning') {
              dispatchGameAction('solo-local-player', {
                game: 'slots',
                action: 'spin',
                betAmount: soloSlotsBetRef.current,
              });
            }
          } else {
            handlePlayerAction('solo-local-player', 'A');
          }
        }
        if (key === 'escape' || key === 'backspace') {
          handlePlayerAction('solo-local-player', 'B');
        }
      } else if (key === 'escape') {
        setShowQrModal(false);
        setFocusedSessionId(null);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
      // Firefox dispara el "click" del botón enfocado al soltar Espacio: lo cancelamos en 1 Jugador.
      if (isSolo && e.key === ' ' && (e.target as HTMLElement | null)?.tagName === 'BUTTON') {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [isSolo, handlePlayerAction, dispatchGameAction]);

  // 60 FPS Authoritative Simulation Loop
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let walkAccum = 0;
    let lastNetworkSync = 0;
    let lastReactSync = 0;
    let lastAnimSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      walkAccum += dt;
      const advanceAnim = walkAccum >= 0.14;
      if (advanceAnim) walkAccum = 0;

      if (isSolo) {
        const solo = playersRef.current.get('solo-local-player');
        if (
          solo &&
          !solo.currentSessionId &&
          !solo.activeStationId &&
          solo.status === 'active' &&
          !solo.isBeingEscorted
        ) {
          const keys = keysRef.current;
          let kx = 0;
          let ky = 0;
          if (keys.has('arrowleft') || keys.has('a')) kx -= 1;
          if (keys.has('arrowright') || keys.has('d')) kx += 1;
          if (keys.has('arrowup') || keys.has('w')) ky -= 1;
          if (keys.has('arrowdown') || keys.has('s')) ky += 1;
          const len = Math.hypot(kx, ky);
          if (len > 1) {
            kx /= len;
            ky /= len;
          }
          solo.vx = kx;
          solo.vy = ky;
        } else if (solo) {
          solo.vx = 0;
          solo.vy = 0;
        }
      }

      let nearbyChanged = false;

      // 1. Update active players in Lobby
      for (const p of playersRef.current.values()) {
        if (
          p.currentSessionId ||
          p.activeStationId ||
          p.status !== 'active' ||
          p.isBeingEscorted ||
          p.hasLeftFloor
        ) {
          if (!p.isBeingEscorted) {
            p.isMoving = false;
          }
          continue;
        }

        const speedMag = Math.hypot(p.vx, p.vy);
        if (speedMag > 0.08) {
          p.isMoving = true;
          p.dir = getDominantDirection(p.vx, p.vy, p.dir);
          const nextX = p.x + p.vx * WALK_SPEED * dt;
          const nextY = p.y + p.vy * WALK_SPEED * dt;
          const resolved = resolveMovementCollision(p.x, p.y, nextX, nextY, 6);
          p.x = resolved.x;
          p.y = resolved.y;
          if (advanceAnim) {
            p.walkFrame = p.walkFrame === 1 ? 2 : 1;
          }
        } else {
          p.isMoving = false;
          p.walkFrame = 0;
        }

        const near = findNearbyStation(p.x, p.y);
        const nextNearby = near?.id ?? null;
        if (p.nearbyStationId !== nextNearby) {
          p.nearbyStationId = nextNearby;
          nearbyChanged = true;
        }
      }

      // 2. Update Security Guard Expulsion Sequences
      const exitX = 21.5 * TILE_SIZE;
      const exitY = 24.8 * TILE_SIZE;

      for (const guard of guardsRef.current) {
        if (guard.phase === 'done') continue;
        const target = playersRef.current.get(guard.targetPlayerId);
        if (!target) {
          guard.phase = 'done';
          continue;
        }

        if (guard.phase === 'approaching') {
          const destX = target.x > LOGICAL_WIDTH - 48 ? target.x - 16 : target.x + 16;
          const destY = target.y;
          const dx = destX - guard.x;
          const dy = destY - guard.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 4) {
            guard.x = destX;
            guard.y = destY;
            guard.dir = target.x < guard.x ? 'left' : 'right';
            target.dir = target.x < guard.x ? 'right' : 'left';
            guard.phase = 'dialogue';
          } else {
            const speed = 150;
            const vx = dx / dist;
            const vy = dy / dist;
            guard.x += vx * speed * dt;
            guard.y += vy * speed * dt;
            guard.dir = getDominantDirection(vx, vy, guard.dir);
            if (advanceAnim) {
              guard.walkFrame = guard.walkFrame === 1 ? 2 : 1;
            }
          }
        } else if (guard.phase === 'dialogue') {
          guard.dialogueTimer -= dt;
          if (guard.dialogueTimer <= 0) {
            guard.phase = 'escorting';
          }
        } else if (guard.phase === 'escorting') {
          const dx = exitX - guard.x;
          const dy = exitY - guard.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 5) {
            guard.phase = 'done';
            target.hasLeftFloor = true;
            target.isBeingEscorted = false;
            target.isMoving = false;
          } else {
            const escortSpeed = 108;
            const vx = dx / dist;
            const vy = dy / dist;
            guard.x += vx * escortSpeed * dt;
            guard.y += vy * escortSpeed * dt;
            guard.dir = getDominantDirection(vx, vy, 'down');

            target.x = guard.x - 14;
            target.y = guard.y;
            target.dir = guard.dir;
            target.isMoving = true;

            if (advanceAnim) {
              guard.walkFrame = guard.walkFrame === 1 ? 2 : 1;
              target.walkFrame = guard.walkFrame;
            }
          }
        }
      }
      guardsRef.current = guardsRef.current.filter((g) => g.phase !== 'done');

      // 3. Update Coin Burst Particles
      for (const pt of particlesRef.current) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        if (!pt.label) {
          pt.vy += 95 * dt;
        }
        pt.life -= dt;
      }
      particlesRef.current = particlesRef.current.filter((pt) => pt.life > 0);

      // 4. Tick Parallel Sessions
      sessionManagerRef.current.tick(
        now,
        dt,
        (id) => playersRef.current.get(id),
        roomSettings,
        sessionCallbacks
      );

      const isAnimating = sessionManagerRef.current.isAnyLiveSessionAnimating();
      if (gamesDirtyRef.current || (isAnimating && now - lastAnimSync >= 65)) {
        lastAnimSync = now;
        const wasDirty = gamesDirtyRef.current;
        gamesDirtyRef.current = false;
        setSessionsSnapshot(sessionManagerRef.current.getSessionsSnapshot());
        if (wasDirty && !isSolo) {
          broadcastStateSync();
        }
      }

      if (!isSolo && (nearbyChanged || now - lastNetworkSync >= 65)) {
        lastNetworkSync = now;
        broadcastStateSync();
      }

      if (nearbyChanged || now - lastReactSync >= 200) {
        lastReactSync = now;
        syncReactSnapshots();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isSolo, roomSettings, sessionCallbacks, broadcastStateSync, syncReactSnapshots]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      retroSfx.playButtonClick();
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    retroSfx.setMuted(next);
  };

  const handleCloseSession = (session: GameSession) => {
    if (isSolo) {
      handlePlayerAction('solo-local-player', 'B');
      return;
    }

    for (const pid of session.playerIds) {
      const p = playersRef.current.get(pid);
      if (!p) continue;
      const check = sessionManagerRef.current.canExitSession(p);
      if (!check.ok) {
        notifyPlayer(undefined, `Hay jugadas activas en curso en ${GameRegistry.getStation(session.stationId)?.shortName ?? 'la mesa'}.`, 'alert');
        return;
      }
    }

    for (const pid of [...session.playerIds]) {
      const p = playersRef.current.get(pid);
      if (p) {
        sessionManagerRef.current.exitSession(p);
        p.activeStationId = null;
        p.currentSessionId = null;
      }
      GameRegistry.onExitStation(pid, session.stationId);
    }

    retroSfx.playCancel();
    if (focusedSessionId === session.sessionId) {
      setFocusedSessionId(null);
    }
    syncReactSnapshots();
    broadcastStateSync({
      text: 'Mesa cerrada por el anfitrión',
      tone: 'info',
    });
  };

  const soloPlayer = isSolo ? playersRef.current.get('solo-local-player') : undefined;
  const soloAvailableCredit = soloPlayer
    ? EconomyManager.getAvailableCredit(soloPlayer, roomSettings)
    : 0;
  const soloActiveSession = soloPlayer?.currentSessionId
    ? sessionsSnapshot[soloPlayer.currentSessionId]
    : undefined;
  const isSoloMobileArcade =
    isSolo &&
    soloActiveSession !== undefined &&
    getStationDisplayMode(soloActiveSession.stationId) === 'mobile_arcade';

  const [viewportW, setViewportW] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const [showPipMap, setShowPipMap] = useState(true);
  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const tvSessions = useMemo(
    () =>
      Object.values(sessionsSnapshot)
        .filter((s) => s.displayMode === 'tv_table')
        .sort((a, b) => a.createdAt - b.createdAt),
    [sessionsSnapshot]
  );

  const focusedSession = focusedSessionId
    ? tvSessions.find((s) => s.sessionId === focusedSessionId)
    : undefined;

  const winnerPlayer = winnerId ? playersRef.current.get(winnerId) : undefined;
  const selectedTestPlayer = testTargetPlayerId
    ? playersRef.current.get(testTargetPlayerId)
    : undefined;

  const renderSessionPanel = (session: GameSession, isFocused: boolean) => {
    const station = GameRegistry.getStation(session.stationId);
    const d = session.data;
    const isSoloSeatedHere = isSolo && soloPlayer && soloPlayer.currentSessionId === session.sessionId;

    return (
      <section
        key={session.sessionId}
        className="snes-frame rounded-xl p-3 sm:p-4 flex flex-col gap-3 flex-1 min-h-0 min-w-0 overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#5C222E] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-pixel text-xs sm:text-sm text-[#FACC15] truncate">
              {station?.name.toUpperCase()}
            </h2>
            <span className="text-[11px] font-mono-tabular text-[#E5D3B3] whitespace-nowrap">
              · {session.playerIds.length} {session.playerIds.length === 1 ? 'jug.' : 'jugs.'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                retroSfx.playButtonClick();
                setFocusedSessionId(isFocused ? null : session.sessionId);
              }}
              className="px-2.5 py-1 rounded text-[11px] font-semibold bg-[#2C111B] hover:bg-[#3E1826] border border-[#8C6218] text-[#FDE68A] flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {isFocused ? (
                <>
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Volver al Mosaico</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Maximizar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCloseSession(session)}
              className="px-2.5 py-1 rounded text-[11px] font-bold snes-button-velvet cursor-pointer whitespace-nowrap"
            >
              {isSolo ? 'Salir (Esc)' : 'Cerrar'}
            </button>
          </div>
        </div>

        {/* Game HostView: se escala para caber en el panel (sin barras de desplazamiento) */}
        <div className="relative flex-1 min-h-0 min-w-0">
        <FitToBox innerClassName="space-y-3">
          {d.gameType === 'blackjack' && <BlackjackHostView state={d.state} />}
          {d.gameType === 'roulette' && <RouletteHostView state={d.state} />}
          {d.gameType === 'horse_racing' && <HorseRacingHostView state={d.state} />}
          {d.gameType === 'poker' && (
            <PokerHostView
              state={d.state}
              isSolo={isSolo}
              soloCards={soloPrivatePoker}
            />
          )}
          {d.gameType === 'truco' && (
            <TrucoHostView
              state={d.state}
              isSolo={isSolo}
              soloCards={soloPrivateTruco.cards}
              soloEnvido={soloPrivateTruco.envido}
              onPlaySoloCard={
                soloPlayer
                  ? (cardIndex) =>
                      dispatchGameAction(soloPlayer.id, {
                        game: 'truco',
                        action: 'play_card',
                        cardIndex,
                      })
                  : undefined
              }
            />
          )}

          {/* Embedded Controller in 1-Player PC mode */}
          {isSoloSeatedHere && soloPlayer && (
            <div className="pt-3 border-t border-[#5C222E]">
              {d.gameType === 'blackjack' && (
                <BlackjackControllerView
                  state={d.state}
                  playerId={soloPlayer.id}
                  playerBalance={soloPlayer.balance}
                  onBet={(amount) =>
                    dispatchGameAction(soloPlayer.id, { game: 'blackjack', action: 'bet', amount })
                  }
                  onHit={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'blackjack', action: 'hit' })
                  }
                  onStand={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'blackjack', action: 'stand' })
                  }
                  onDouble={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'blackjack', action: 'double' })
                  }
                  onNewHand={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'blackjack', action: 'new_hand' })
                  }
                  onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                />
              )}
              {d.gameType === 'roulette' && (
                <RouletteControllerView
                  state={d.state}
                  playerId={soloPlayer.id}
                  playerBalance={soloPlayer.balance}
                  onPlaceBet={(kind, amount, number) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'roulette',
                      action: 'place_bet',
                      kind,
                      amount,
                      number,
                    })
                  }
                  onClearBets={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'roulette', action: 'clear_bets' })
                  }
                  onReady={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'roulette', action: 'ready' })
                  }
                  onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                />
              )}
              {d.gameType === 'horse_racing' && (
                <HorseRacingControllerView
                  state={d.state}
                  playerId={soloPlayer.id}
                  playerBalance={soloPlayer.balance}
                  onPlaceBet={(horseId, amount) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'horse_racing',
                      action: 'place_bet',
                      horseId,
                      amount,
                    })
                  }
                  onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                />
              )}
              {d.gameType === 'poker' && (
                <PokerControllerView
                  state={d.state}
                  playerId={soloPlayer.id}
                  playerBalance={soloPlayer.balance}
                  privateCards={soloPrivatePoker}
                  hideCardsInPanel={true}
                  onSetBlinds={(smallBlind) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'poker',
                      action: 'set_blinds',
                      smallBlind,
                    })
                  }
                  onAddBot={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'add_bot' })
                  }
                  onRemoveBots={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'remove_bots' })
                  }
                  onStartHand={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'start_hand' })
                  }
                  onCheckCall={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'check_call' })
                  }
                  onRaise={(amount) =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'raise', amount })
                  }
                  onAllIn={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'all_in' })
                  }
                  onFold={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'poker', action: 'fold' })
                  }
                  onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                />
              )}
              {d.gameType === 'truco' && (
                <TrucoControllerView
                  state={d.state}
                  playerId={soloPlayer.id}
                  playerBalance={soloPlayer.balance}
                  privateCards={soloPrivateTruco.cards}
                  envidoScore={soloPrivateTruco.envido}
                  hideCardsInPanel={true}
                  onConfigure={(m, targetPoints, entryAnte) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'truco',
                      action: 'configure',
                      mode: m,
                      targetPoints,
                      entryAnte,
                    })
                  }
                  onAddBot={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'truco', action: 'add_bot' })
                  }
                  onRemoveBots={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'truco', action: 'remove_bots' })
                  }
                  onStartMatch={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'truco', action: 'start_match' })
                  }
                  onPlayCard={(cardIndex) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'truco',
                      action: 'play_card',
                      cardIndex,
                    })
                  }
                  onCallEnvido={(kind) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'truco',
                      action: 'call_envido',
                      kind,
                    })
                  }
                  onCallTruco={(kind) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'truco',
                      action: 'call_truco',
                      kind,
                    })
                  }
                  onRespondCall={(accept) =>
                    dispatchGameAction(soloPlayer.id, {
                      game: 'truco',
                      action: 'respond_call',
                      accept,
                    })
                  }
                  onFold={() =>
                    dispatchGameAction(soloPlayer.id, { game: 'truco', action: 'fold' })
                  }
                  onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                />
              )}
            </div>
          )}
        </FitToBox>
        </div>
      </section>
    );
  };

  return (
    <div
      ref={containerRef}
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#14070B] text-[#FAF3E0]"
    >
      {/* Host Top Bar */}
      <header className="shrink-0 h-14 px-3 sm:px-4 bg-[#1B0910] border-b-2 border-[#D4A024] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 shrink-0">
          <span className="font-pixel text-xs sm:text-sm text-[#FACC15] tracking-tight whitespace-nowrap">
            ROYAL PIXEL CASINO
          </span>
          <span className="text-[#78350F]" aria-hidden="true">·</span>
          {isSolo ? (
            <span className="text-xs text-[#E5D3B3] whitespace-nowrap">
              1P · Meta <strong className="font-mono-tabular text-[#FACC15]">${roomSettings.victoryGoal.toLocaleString()}</strong>
            </span>
          ) : (
            <div className="flex items-center gap-2 text-xs whitespace-nowrap">
              <span className="text-[#E5D3B3]">Sala</span>
              <span className="font-mono-tabular font-bold text-sm tracking-widest text-[#FACC15]">
                {roomSettings.roomCode}
              </span>
              <span className="text-[#78350F]" aria-hidden="true">·</span>
              <span className="text-[#E5D3B3] font-mono-tabular">
                {leaderboard.length} {leaderboard.length === 1 ? 'jug.' : 'jugs.'}
              </span>
            </div>
          )}
        </div>

        {/* Live Leaderboard */}
        <div className="hidden md:flex items-center gap-3 overflow-x-auto py-1 min-w-0">
          {leaderboard.length === 0 ? (
            <span className="text-xs text-[#C4A882] whitespace-nowrap">
              Esperando jugadores desde el celular o pestaña de control…
            </span>
          ) : (
            leaderboard.slice(0, 5).map((p, index) => (
              <div
                key={p.id}
                className={`flex items-center gap-1.5 shrink-0 text-xs ${
                  p.status === 'eliminated' ? 'opacity-50' : ''
                }`}
              >
                <SpritePreview colorId={p.colorId} scale={1.1} />
                <span className="font-medium text-[#FAF3E0] max-w-[80px] truncate">
                  {index === 0 && leaderboard.length > 1 && p.status === 'active'
                    ? `★ ${p.name}`
                    : p.name}
                </span>
                <span className="font-mono-tabular font-bold text-[#34D399]">
                  ${p.balance.toLocaleString()}
                </span>
                {p.debt > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#7C2D12] border border-[#F59E0B] text-[10px] font-mono-tabular font-bold text-[#FDE68A] whitespace-nowrap">
                    Deuda: -${p.debt.toLocaleString()}
                  </span>
                )}
                {p.status === 'eliminated' && (
                  <span className="text-[10px] font-semibold text-[#FDA4AF]">Expulsado</span>
                )}
                {index < Math.min(leaderboard.length, 5) - 1 && (
                  <span className="text-[#5C222E] pl-1" aria-hidden="true">|</span>
                )}
              </div>
            ))
          )}
        </div>

        {/* Host Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              retroSfx.playButtonClick();
              setShowTestPanel((v) => !v);
            }}
            className={`px-2.5 py-1.5 rounded text-xs font-medium border flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
              showTestPanel
                ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                : 'bg-[#2C111B] hover:bg-[#3E1826] border-[#8C6218] text-[#FAF3E0]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#FACC15]" />
            <span className="hidden sm:inline">Test Economía</span>
          </button>

          {!isSolo && (
            <>
              <button
                type="button"
                onClick={handleCopyLink}
                className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#2C111B] hover:bg-[#3E1826] border border-[#8C6218] text-[#FAF3E0] flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5 text-[#FACC15]" />}
                <span className="hidden xl:inline">{copied ? 'Copiado' : 'Copiar Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  retroSfx.playButtonClick();
                  setShowQrModal(true);
                }}
                className="px-2.5 py-1.5 rounded text-xs font-medium snes-button-gold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                <span>QR</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="p-1.5 rounded bg-[#2C111B] hover:bg-[#3E1826] border border-[#5C222E] text-[#E5D3B3] cursor-pointer transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Pantalla Completa"
            className="p-1.5 rounded bg-[#2C111B] hover:bg-[#3E1826] border border-[#5C222E] text-[#FAF3E0] cursor-pointer transition-colors"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              retroSfx.playCancel();
              onExitToStart();
            }}
            className="px-2.5 py-1.5 rounded text-xs font-medium bg-[#4C0519] hover:bg-[#6D0B28] border border-[#9F1239] text-[#FFE4E6] flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      {/* Main Dynamic Mosaic / Split-Screen Viewport */}
      <main className="relative flex-1 min-h-0 p-2 sm:p-3 casino-carpet-bg overflow-hidden">
        {/* CASE 0: Focused Session Fullscreen View */}
        {focusedSession ? (
          <div className="w-full h-full flex flex-col">
            {renderSessionPanel(focusedSession, true)}
          </div>
        ) : tvSessions.length === 0 ? (
          /* CASE 1: 0 Active TV Tables -> 100% Lobby 2D */
          <div className="relative w-full h-full max-w-[1280px] mx-auto flex items-center justify-center">
            <CasinoCanvas
              playersRef={playersRef}
              guardsRef={guardsRef}
              particlesRef={particlesRef}
              isSoloMode={isSolo}
            />

            <div className="pointer-events-none absolute bottom-3 left-3 bg-[#14070B]/90 border border-[#8C6218] px-3 py-1.5 rounded text-[11px] text-[#E5D3B3]">
              {isSolo ? (
                <span>Mover: WASD o Flechas · Entrar a mesa / Cajero: Espacio · Salir: Esc</span>
              ) : leaderboard.length === 0 ? (
                <span>Escanea el QR o abre el link en tu celular para unirte a la sala {roomSettings.roomCode}</span>
              ) : (
                <span>
                  Meta: ${roomSettings.victoryGoal.toLocaleString()} · Tope deuda: ${roomSettings.maxDebt.toLocaleString()} · Retención: {roomSettings.repaymentPercentage}%
                </span>
              )}
            </div>
          </div>
        ) : tvSessions.length === 1 ? (
          /* CASE 2: 1 Active TV Table -> Split-Screen 65% Table / 35% Live Lobby */
          <div className="w-full h-full grid grid-cols-1 lg:grid-cols-[65%_1fr] gap-3 min-h-0">
            {renderSessionPanel(tvSessions[0], false)}

            <section className="snes-frame rounded-xl p-2.5 flex flex-col gap-2 min-h-0">
              <div className="flex items-center justify-between text-xs border-b border-[#5C222E] pb-1.5 shrink-0">
                <span className="font-pixel text-[11px] text-[#FACC15]">LOBBY EN VIVO</span>
                <span className="text-[11px] text-[#E5D3B3]">
                  {leaderboard.filter((p) => !p.currentSessionId).length} en salón
                </span>
              </div>
              <div className="flex-1 min-h-0 flex items-center justify-center">
                <CasinoCanvas
                  playersRef={playersRef}
                  guardsRef={guardsRef}
                  particlesRef={particlesRef}
                  isSoloMode={isSolo}
                />
              </div>
            </section>
          </div>
        ) : (
          /* CASE 3: 2+ Active TV Tables -> mosaico que reparte TODA la pantalla (sin scroll) */
          (() => {
            const n = tvSessions.length;
            const minimapInGrid = n <= 5;
            const cells = n + (minimapInGrid ? 1 : 0);
            let cols: number;
            let template: string | undefined;
            if (viewportW < 768) {
              cols = 1;
            } else if (cells === 3 && viewportW >= 1100) {
              cols = 3;
              template = 'minmax(0,1fr) minmax(0,1fr) minmax(0,0.6fr)';
            } else {
              cols = cells <= 4 ? 2 : 3;
            }
            const rows = Math.ceil(cells / cols);

            const minimapCell = (
              <section
                key="minimap-cell"
                className="snes-frame rounded-xl p-2.5 flex flex-col gap-2 min-h-0 min-w-0 overflow-hidden"
              >
                <div className="flex items-center justify-between text-xs border-b border-[#5C222E] pb-1.5 shrink-0">
                  <span className="font-pixel text-[11px] text-[#FACC15]">MINIMAPA LOBBY</span>
                  <span className="text-[11px] text-[#A7F3D0]">En vivo</span>
                </div>
                <div className="flex-1 min-h-0 flex items-center justify-center">
                  <CasinoCanvas
                    playersRef={playersRef}
                    guardsRef={guardsRef}
                    particlesRef={particlesRef}
                    isSoloMode={isSolo}
                  />
                </div>
              </section>
            );

            return (
              <div
                className="relative w-full h-full grid gap-3 min-h-0"
                style={{
                  gridTemplateColumns: template ?? `repeat(${cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
                }}
              >
                {tvSessions.map((session) => renderSessionPanel(session, false))}

                {minimapInGrid ? (
                  minimapCell
                ) : showPipMap ? (
                  /* PiP del lobby cuando hay muchas mesas (se puede ocultar) */
                  <aside className="hidden lg:flex flex-col gap-1 fixed bottom-4 right-4 z-30 w-56 snes-frame rounded-xl p-2 shadow-2xl">
                    <div className="flex items-center justify-between text-[10px] px-1">
                      <span className="font-pixel text-[#FACC15]">MINIMAPA LOBBY</span>
                      <button
                        type="button"
                        onClick={() => setShowPipMap(false)}
                        aria-label="Ocultar minimapa"
                        className="px-1 text-[#E5D3B3] hover:text-[#FACC15] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="w-full aspect-[16/10]">
                      <CasinoCanvas
                        playersRef={playersRef}
                        guardsRef={guardsRef}
                        particlesRef={particlesRef}
                        isSoloMode={isSolo}
                      />
                    </div>
                  </aside>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowPipMap(true)}
                    className="hidden lg:block fixed bottom-4 right-4 z-30 px-2 py-1 rounded text-[10px] font-pixel snes-button-gold cursor-pointer"
                  >
                    MINIMAPA
                  </button>
                )}
              </div>
            );
          })()
        )}

        {/* Solo Notification / Low Balance Cashier Prompt */}
        {isSolo && soloPlayer && soloPlayer.balance <= 0 && soloPlayer.status === 'active' && !showSoloCashier && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 snes-frame px-4 py-2 rounded-lg flex items-center gap-3 z-20">
            <span className="text-xs text-[#FDE68A] font-medium">
              ¡Saldo en $0! Cupo disponible: ${soloAvailableCredit.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={() => setShowSoloCashier(true)}
              className="px-3 py-1 rounded text-xs font-bold snes-button-gold cursor-pointer"
            >
              Abrir Cajero
            </button>
          </div>
        )}

        {isSolo && soloBanner && (
          <div className="pointer-events-none absolute top-3 left-3 bg-[#14070B]/95 border border-[#D4A024] px-3 py-2 rounded text-xs text-[#FEF08A] max-w-sm z-20">
            {soloBanner.text}
          </div>
        )}

        {/* Floating Quick Economy Test Panel */}
        {showTestPanel && (
          <aside className="absolute top-3 right-3 z-50 w-80 snes-frame rounded-xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#FACC15]" />
                <h3 className="font-pixel text-xs text-[#FACC15]">TEST ECONOMÍA</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowTestPanel(false)}
                aria-label="Cerrar Test"
                className="p-1 rounded hover:bg-[#381421] text-[#E5D3B3] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {leaderboard.length === 0 ? (
              <p className="text-xs text-[#C4A882]">
                Conecta al menos un jugador (o entra en 1 Jugador) para simular eventos económicos.
              </p>
            ) : (
              <>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[#E5D3B3]">Jugador objetivo</span>
                  <select
                    value={testTargetPlayerId}
                    onChange={(e) => setTestTargetPlayerId(e.target.value)}
                    className="w-full h-9 px-2.5 rounded bg-[#14070B] border border-[#8C6218] text-xs text-[#FAF3E0] focus:outline-none focus:border-[#FACC15]"
                  >
                    {leaderboard.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (${p.balance} | Deuda ${p.debt})
                      </option>
                    ))}
                  </select>
                </label>

                {selectedTestPlayer && (
                  <div className="grid grid-cols-3 gap-2 bg-[#14070B] border border-[#4A1C2A] rounded p-2 text-center">
                    <div>
                      <div className="text-[10px] text-[#C4A882]">Saldo</div>
                      <div className="font-mono-tabular text-xs font-bold text-[#34D399]">
                        ${selectedTestPlayer.balance.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#C4A882]">Deuda</div>
                      <div className="font-mono-tabular text-xs font-bold text-[#FBBF24]">
                        -${selectedTestPlayer.debt.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-[#C4A882]">Gracia</div>
                      <div className="font-mono-tabular text-xs font-bold text-[#FAF3E0]">
                        {selectedTestPlayer.roundsWithoutPayment}/{roomSettings.graceRounds}
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleRunEconomyTest('win1000')}
                    className="w-full py-2 px-3 rounded text-xs font-semibold snes-button-emerald cursor-pointer text-left flex items-center justify-between"
                  >
                    <span>+ $1.000 (Simular premio)</span>
                    <span className="font-mono-tabular text-[11px]">+{roomSettings.repaymentPercentage}% deuda</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunEconomyTest('loss1500')}
                    className="w-full py-2 px-3 rounded text-xs font-semibold snes-button-velvet cursor-pointer text-left flex items-center justify-between"
                  >
                    <span>- $1.500 (Simular pérdida)</span>
                    <span className="font-mono-tabular text-[11px]">Riesgo quiebra</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRunEconomyTest('retention')}
                    className="w-full py-2 px-3 rounded text-xs font-semibold snes-button-gold cursor-pointer text-left flex items-center justify-between"
                  >
                    <span>Aplicar retención</span>
                    <span className="font-mono-tabular text-[11px]">{roomSettings.repaymentPercentage}%</span>
                  </button>
                </div>

                {testFeedback && (
                  <div className="bg-[#0B3B24] border border-[#166534] rounded p-2 text-[11px] text-[#ECFDF5] leading-snug">
                    {testFeedback}
                  </div>
                )}
              </>
            )}
          </aside>
        )}
      </main>

      {/* QR Code & Join Link Modal */}
      {showQrModal && !isSolo && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowQrModal(false)}
        >
          <div
            className="snes-frame rounded-xl max-w-md w-full p-6 flex flex-col items-center text-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between">
              <h2 className="font-pixel text-sm text-[#FACC15]">UNIRSE CON EL CELULAR</h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowUrlSettings((v) => !v)}
                  aria-label="Ajustar URL Pública"
                  title="Ajustar URL Pública / Pre"
                  className="p-1.5 rounded hover:bg-[#381421] text-[#FACC15] cursor-pointer"
                >
                  <Settings className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrModal(false)}
                  aria-label="Cerrar"
                  className="p-1.5 rounded hover:bg-[#381421] text-[#E5D3B3] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* URL Mode Selector */}
            <div className="w-full space-y-2">
              <div className="flex rounded-lg bg-[#14070B] p-1 border border-[#5C222E] gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setUrlMode('dev');
                    setUrlModeState('dev');
                  }}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    urlMode === 'dev'
                      ? 'bg-[#D4A024] text-[#14070B]'
                      : 'text-[#C4A882] hover:text-[#FAF3E0]'
                  }`}
                >
                  URL Activa (dev)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUrlMode('pre');
                    setUrlModeState('pre');
                  }}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    urlMode === 'pre'
                      ? 'bg-[#D4A024] text-[#14070B]'
                      : 'text-[#C4A882] hover:text-[#FAF3E0]'
                  }`}
                >
                  URL Pública (pre)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUrlMode('custom');
                    setUrlModeState('custom');
                    setShowUrlSettings(true);
                  }}
                  className={`py-1 px-2.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                    urlMode === 'custom'
                      ? 'bg-[#D4A024] text-[#14070B]'
                      : 'text-[#C4A882] hover:text-[#FAF3E0]'
                  }`}
                >
                  Manual
                </button>
              </div>

              {urlMode === 'pre' ? (
                <div className="bg-[#4C0519] border border-[#FB7185] rounded p-2 text-[11px] text-[#FFE4E6] text-left leading-snug">
                  ⚠️ Si aparece <strong>«No se encuentra esta página»</strong>, es porque Cloud Run aún no tiene desplegado <em>ais-pre</em> (debes pulsar <strong>«Share»</strong> en la esquina superior de AI Studio para publicarla). Usa <strong>URL Activa (dev)</strong> para conectarte de inmediato.
                </div>
              ) : (
                <div className="bg-[#0B3B24] border border-[#166534] rounded p-1.5 text-[11px] text-[#A7F3D0] text-center">
                  ✓ Usando la URL del servidor en ejecución actual.
                </div>
              )}
            </div>

            {showUrlSettings && (
              <div className="w-full bg-[#14070B] border border-[#8C6218] rounded-lg p-3 space-y-2 text-left">
                <p className="text-[11px] text-[#FDE68A] font-semibold">Configurar URL Personalizada</p>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={customPublicUrlInput}
                    onChange={(e) => setCustomPublicUrlInput(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 h-8 px-2 rounded bg-[#210c13] border border-[#5C222E] text-xs text-[#FAF3E0] focus:outline-none focus:border-[#FACC15]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      saveCustomPublicUrl(customPublicUrlInput);
                      setUrlMode('custom');
                      setUrlModeState('custom');
                      setShowUrlSettings(false);
                    }}
                    className="px-3 h-8 rounded text-xs font-bold snes-button-gold cursor-pointer whitespace-nowrap"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            )}

            <div className="p-3 bg-white rounded-lg border-4 border-[#D4A024]">
              <QRCodeSVG value={joinUrl} size={196} level="M" includeMargin={false} />
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[#E5D3B3]">Código de Sala</p>
              <p className="font-mono-tabular text-2xl font-bold tracking-[0.25em] text-[#FACC15]">
                {roomSettings.roomCode}
              </p>
            </div>

            <div className="w-full bg-[#14070B] border border-[#5C222E] rounded p-2.5 text-[11px] font-mono-tabular text-[#C4A882] break-all">
              {joinUrl}
            </div>

            <div className="w-full flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex-1 py-2.5 px-4 rounded font-semibold text-xs snes-button-gold flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Link Copiado' : 'Copiar Link'}</span>
              </button>
              <a
                href={joinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-2.5 px-4 rounded font-semibold text-xs snes-button-emerald flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Probar Control Aquí</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 1-Player PC Cashier Modal */}
      {isSolo && showSoloCashier && soloPlayer && (
        <div className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="snes-frame rounded-xl max-w-md w-full p-6 flex flex-col gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#FDE68A]">Ventanilla de Préstamos</p>
                <h2 className="font-pixel text-base text-[#FACC15] mt-1">CAJERO DEL CASINO</h2>
              </div>
              <Coins className="w-6 h-6 text-[#FACC15]" />
            </div>

            <div className="grid grid-cols-3 gap-2.5 bg-[#14070B] border border-[#5C222E] rounded-lg p-3 text-center">
              <div>
                <div className="text-[11px] text-[#C4A882]">Saldo actual</div>
                <div className="font-mono-tabular text-sm font-bold text-[#34D399]">
                  ${soloPlayer.balance.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C4A882]">Deuda actual</div>
                <div className="font-mono-tabular text-sm font-bold text-[#FBBF24]">
                  -${soloPlayer.debt.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C4A882]">Cupo libre</div>
                <div className="font-mono-tabular text-sm font-bold text-[#FAF3E0]">
                  ${soloAvailableCredit.toLocaleString()}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#E5D3B3] bg-[#2C111B] border border-[#8C6218] rounded p-3 leading-relaxed">
              Regla de retención: se descontará automáticamente el{' '}
              <strong className="text-[#FACC15]">{roomSettings.repaymentPercentage}%</strong> de cada ganancia neta hasta saldar tu deuda.
            </p>

            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={soloAvailableCredit < 250}
                  onClick={() => handlePlayerLoan(soloPlayer.id, 250)}
                  className="py-2.5 px-3 rounded text-xs font-bold snes-button-gold cursor-pointer disabled:opacity-40"
                >
                  Pedir $250
                </button>
                <button
                  type="button"
                  disabled={soloAvailableCredit < 500}
                  onClick={() => handlePlayerLoan(soloPlayer.id, 500)}
                  className="py-2.5 px-3 rounded text-xs font-bold snes-button-gold cursor-pointer disabled:opacity-40"
                >
                  Pedir $500
                </button>
              </div>
              <button
                type="button"
                disabled={soloAvailableCredit <= 0}
                onClick={() => handlePlayerLoan(soloPlayer.id, soloAvailableCredit)}
                className="w-full py-2.5 px-4 rounded text-xs font-bold snes-button-emerald cursor-pointer disabled:opacity-40"
              >
                Pedir Máximo Disponible (${soloAvailableCredit.toLocaleString()})
              </button>

              {soloPlayer.debt > 0 && soloPlayer.balance > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    handlePlayerPayDebt(
                      soloPlayer.id,
                      Math.min(soloPlayer.debt, soloPlayer.balance)
                    )
                  }
                  className="w-full py-2 px-4 rounded text-xs font-semibold bg-[#1B3A2B] hover:bg-[#234E39] border border-[#34D399] text-[#A7F3D0] cursor-pointer"
                >
                  Abonar Deuda (${Math.min(soloPlayer.debt, soloPlayer.balance).toLocaleString()})
                </button>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => handlePlayerAction(soloPlayer.id, 'B')}
                className="px-5 py-2.5 rounded text-xs font-bold snes-button-velvet cursor-pointer"
              >
                Salir de Ventanilla (B)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1-Player PC Modal ONLY for mobile_arcade (Slots & Hi-Lo) */}
      {isSoloMobileArcade && soloPlayer && soloActiveSession && (
        <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
          <div className="snes-frame rounded-2xl max-w-4xl w-full h-[min(92dvh,820px)] overflow-hidden p-4 sm:p-6 flex flex-col gap-4">
            <div className="vga-titlebar shrink-0 flex items-center justify-between gap-3 px-3 py-2 -mx-2 -mt-2 sm:-mx-4 sm:-mt-4">
              <h2 className="font-pixel text-sm sm:text-base text-[#FACC15]">
                {GameRegistry.getStation(soloActiveSession.stationId)?.name.toUpperCase()}
              </h2>
              <button
                type="button"
                onClick={() => handlePlayerAction(soloPlayer.id, 'B')}
                className="px-3 py-1.5 rounded text-xs font-bold snes-button-velvet cursor-pointer"
              >
                Salir al Lobby (Esc)
              </button>
            </div>

            <div className="relative flex-1 min-h-0 min-w-0">
            <FitToBox centerY innerClassName="flex flex-col gap-4">
            {soloActiveSession.data.gameType === 'slots' && (
              <>
                <SlotsHostView state={soloActiveSession.data.state} />
                <div className="pt-3 border-t border-[#5C222E]">
                  <SlotsControllerView
                    state={soloActiveSession.data.state}
                    playerBalance={soloPlayer.balance}
                    handheldMode={false}
                    selectedBet={soloSlotsBet}
                    onSelectBet={setSoloSlotsBet}
                    onSpin={(betAmount) =>
                      dispatchGameAction(soloPlayer.id, { game: 'slots', action: 'spin', betAmount })
                    }
                    onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                  />
                </div>
              </>
            )}

            {soloActiveSession.data.gameType === 'high_low' && (
              <>
                <HiLoHostView state={soloActiveSession.data.state} />
                <div className="pt-3 border-t border-[#5C222E]">
                  <HiLoControllerView
                    state={soloActiveSession.data.state}
                    playerId={soloPlayer.id}
                    playerBalance={soloPlayer.balance}
                    handheldMode={false}
                    onStart={(betAmount) =>
                      dispatchGameAction(soloPlayer.id, { game: 'high_low', action: 'start', betAmount })
                    }
                    onGuess={(choice) =>
                      dispatchGameAction(soloPlayer.id, { game: 'high_low', action: 'guess', choice })
                    }
                    onCashout={() =>
                      dispatchGameAction(soloPlayer.id, { game: 'high_low', action: 'cashout' })
                    }
                    onExit={() => handlePlayerAction(soloPlayer.id, 'B')}
                  />
                </div>
              </>
            )}
            </FitToBox>
            </div>
          </div>
        </div>
      )}

      {/* Pixel Art Victory Celebration Overlay */}
      {winnerPlayer && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="snes-frame rounded-2xl max-w-lg w-full p-6 sm:p-8 flex flex-col items-center text-center gap-5">
            <div className="flex items-center gap-2 text-[#FACC15]">
              <Trophy className="w-6 h-6" />
              <span className="font-pixel text-xs tracking-wider">META ALCANZADA</span>
              <Trophy className="w-6 h-6" />
            </div>

            <div className="p-4 rounded-xl bg-[#14070B] border-2 border-[#D4A024] flex flex-col items-center gap-3 w-full">
              <SpritePreview colorId={winnerPlayer.colorId} animate scale={3} />
              <div>
                <h2 className="font-pixel text-lg sm:text-xl text-[#FACC15]">
                  ¡{winnerPlayer.name} GANA!
                </h2>
                <p className="text-xs text-[#E5D3B3] mt-1">
                  Campeón absoluto de Royal Pixel Casino libre de deuda
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 w-full bg-[#14070B] border border-[#5C222E] rounded-lg p-3">
              <div>
                <div className="text-[11px] text-[#C4A882]">Saldo Final</div>
                <div className="font-mono-tabular text-sm font-bold text-[#34D399]">
                  ${winnerPlayer.balance.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C4A882]">Ganancias</div>
                <div className="font-mono-tabular text-sm font-bold text-[#FACC15]">
                  ${winnerPlayer.totalWins.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#C4A882]">Préstamos</div>
                <div className="font-mono-tabular text-sm font-bold text-[#FAF3E0]">
                  ${winnerPlayer.totalLoansTaken.toLocaleString()}
                </div>
              </div>
            </div>

            {leaderboard.length > 1 && (
              <div className="w-full text-left space-y-1.5">
                <p className="text-xs font-semibold text-[#E5D3B3]">Clasificación Final</p>
                <div className="space-y-1 max-h-36 overflow-y-auto">
                  {leaderboard.map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs bg-[#1B0910] border border-[#4A1C2A] rounded px-3 py-1.5"
                    >
                      <span className="truncate">
                        {idx + 1}. {p.name}
                      </span>
                      <span className="font-mono-tabular text-[#FACC15]">
                        ${(p.balance - p.debt).toLocaleString()} neto
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="w-full flex flex-col sm:flex-row gap-3 pt-1">
              <button
                type="button"
                onClick={handleNewGame}
                className="flex-1 py-3 px-5 rounded-lg font-pixel text-xs snes-button-gold flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>NUEVA PARTIDA</span>
              </button>
              <button
                type="button"
                onClick={onExitToStart}
                className="py-3 px-5 rounded-lg font-semibold text-xs snes-button-velvet cursor-pointer"
              >
                Salir al Menú
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
