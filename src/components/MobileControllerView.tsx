import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  LogOut,
  Maximize2,
  Minimize2,
  Share,
  ShieldAlert,
  Trophy,
  Wifi,
  X,
} from 'lucide-react';
import { retroSfx } from '../audio/retroSfx';
import { GameRegistry } from '../game/GameRegistry';
import { useFullscreen } from '../hooks/useFullscreen';
import { ClientRealtimeConnector, getPlayerIdForTab, TransportState } from '../net/RealtimeBridge';
import {
  AVATAR_PALETTES,
  HostToClientMessage,
  PlayerSyncSnapshot,
  RoomSettings,
  StationId,
} from '../types/casino';
import {
  GameSession,
  MinigameActionPayload,
  PlayingCard,
  SpanishCard,
} from '../types/minigames';
import { SpritePreview } from './SpritePreview';
import { BlackjackControllerView } from './minigames/BlackjackGameView';
import { HiLoControllerView } from './minigames/HiLoGameView';
import { HorseRacingControllerView } from './minigames/HorseRacingGameView';
import { PokerControllerView } from './minigames/PokerGameView';
import { RouletteControllerView } from './minigames/RouletteGameView';
import { SlotsControllerView } from './minigames/SlotsGameView';
import { TrucoControllerView } from './minigames/TrucoGameView';

interface MobileControllerViewProps {
  initialRoomCode: string;
  onExitToStart: () => void;
}

export function MobileControllerView({
  initialRoomCode,
  onExitToStart,
}: MobileControllerViewProps) {
  const playerId = useMemo(() => getPlayerIdForTab(), []);
  const connectorRef = useRef<ClientRealtimeConnector | null>(null);

  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [playerName, setPlayerName] = useState('Jugador');
  const [colorId, setColorId] = useState(AVATAR_PALETTES[0].id);
  const [autoFullscreen, setAutoFullscreen] = useState(true);
  const [hasJoined, setHasJoined] = useState(false);

  const controllerRootRef = useRef<HTMLDivElement | null>(null);
  const {
    isFullscreen,
    showIosInstallHint,
    dismissIosTip,
    enterFullscreen,
    toggleFullscreen,
  } = useFullscreen({
    targetRef: controllerRootRef,
    lockLandscapeOnMobile: true,
  });

  const [transportState, setTransportState] = useState<TransportState>('connecting');
  const [settings, setSettings] = useState<RoomSettings>({
    roomCode: initialRoomCode.toUpperCase(),
    startingMoney: 1500,
    victoryGoal: 5000,
    maxDebt: 1000,
    repaymentPercentage: 25,
    graceRounds: 5,
  });
  const [allPlayers, setAllPlayers] = useState<PlayerSyncSnapshot[]>([]);
  const [mySnapshot, setMySnapshot] = useState<PlayerSyncSnapshot | null>(null);
  const [activeSessions, setActiveSessions] = useState<Record<string, GameSession>>({});
  const [privatePokerCards, setPrivatePokerCards] = useState<PlayingCard[]>([]);
  const [privateTrucoCards, setPrivateTrucoCards] = useState<SpanishCard[]>([]);
  const [privateEnvidoScore, setPrivateEnvidoScore] = useState<number>(0);
  const [notification, setNotification] = useState<{
    text: string;
    tone: 'info' | 'gold' | 'alert';
  } | null>(null);
  const [roomClosed, setRoomClosed] = useState(false);

  const joyBaseRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastSentVecRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const [stickOffset, setStickOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [pressedBtn, setPressedBtn] = useState<'A' | 'B' | null>(null);

  useEffect(() => {
    if (!hasJoined || !roomCode.trim()) return;

    setRoomClosed(false);
    setTransportState('connecting');

    const connector = new ClientRealtimeConnector(roomCode, playerId, {
      onTransportChange: (state) => {
        setTransportState(state);
      },
      onHostMessage: (msg: HostToClientMessage) => {
        if (msg.type === 'WELCOME') {
          setSettings(msg.settings);
          setMySnapshot(msg.player);
          setActiveSessions(msg.activeSessions ?? {});
          retroSfx.playPlayerJoin();
        } else if (msg.type === 'STATE_SYNC') {
          setSettings(msg.settings);
          setAllPlayers(msg.players);
          setActiveSessions(msg.activeSessions ?? {});
          const me = msg.players.find((p) => p.id === playerId);
          if (me) {
            setMySnapshot(me);
            if (!me.currentSessionId) {
              setPrivatePokerCards([]);
              setPrivateTrucoCards([]);
              setPrivateEnvidoScore(0);
            }
          }
          if (msg.notification) {
            if (!msg.notification.targetPlayerId || msg.notification.targetPlayerId === playerId) {
              setNotification({
                text: msg.notification.text,
                tone: msg.notification.tone,
              });
            }
          }
        } else if (msg.type === 'PRIVATE_HAND') {
          if (msg.stationId === 'poker') {
            setPrivatePokerCards(msg.pokerCards ?? []);
          } else if (msg.stationId === 'truco') {
            setPrivateTrucoCards(msg.trucoCards ?? []);
            setPrivateEnvidoScore(msg.envidoScore ?? 0);
          }
        } else if (msg.type === 'ROOM_CLOSED') {
          setRoomClosed(true);
        }
      },
    });

    connectorRef.current = connector;
    connector.join(playerName.trim() || 'Jugador', colorId);

    const retryJoinId = window.setInterval(() => {
      if (!mySnapshot) {
        connector.join(playerName.trim() || 'Jugador', colorId);
      }
    }, 2000);

    const onBeforeUnload = () => {
      connector.destroy();
    };
    window.addEventListener('beforeunload', onBeforeUnload);

    return () => {
      window.clearInterval(retryJoinId);
      window.removeEventListener('beforeunload', onBeforeUnload);
      connector.destroy();
      connectorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasJoined, roomCode, playerId]);

  const sendVector = useCallback(
    (vx: number, vy: number) => {
      const prev = lastSentVecRef.current;
      const dx = Math.abs(vx - prev.vx);
      const dy = Math.abs(vy - prev.vy);
      if (dx < 0.04 && dy < 0.04 && !(vx === 0 && vy === 0 && (prev.vx !== 0 || prev.vy !== 0))) {
        return;
      }
      lastSentVecRef.current = { vx, vy };
      connectorRef.current?.send({
        type: 'INPUT',
        playerId,
        vx,
        vy,
      });
    },
    [playerId]
  );

  const updateJoystickFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const el = joyBaseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const maxRadius = rect.width * 0.36;

      let dx = clientX - centerX;
      let dy = clientY - centerY;
      const dist = Math.hypot(dx, dy);

      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      setStickOffset({ x: dx, y: dy });

      const normX = Math.abs(dx / maxRadius) < 0.14 ? 0 : dx / maxRadius;
      const normY = Math.abs(dy / maxRadius) < 0.14 ? 0 : dy / maxRadius;
      sendVector(Number(normX.toFixed(2)), Number(normY.toFixed(2)));
    },
    [sendVector]
  );

  const handleJoyPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (activePointerIdRef.current !== null) return;
    activePointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoyPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoyPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    activePointerIdRef.current = null;
    setStickOffset({ x: 0, y: 0 });
    sendVector(0, 0);
  };

  const triggerAction = useCallback(
    (button: 'A' | 'B') => {
      setPressedBtn(button);
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(14);
      }
      if (button === 'A') retroSfx.playConfirm();
      else retroSfx.playCancel();

      connectorRef.current?.send({
        type: 'ACTION',
        playerId,
        button,
      });

      window.setTimeout(() => {
        setPressedBtn((prev) => (prev === button ? null : prev));
      }, 140);
    },
    [playerId]
  );

  const sendGameAction = useCallback(
    (stationId: StationId, payload: MinigameActionPayload) => {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate(12);
      }
      connectorRef.current?.send({
        type: 'GAME_ACTION',
        playerId,
        stationId,
        sessionId: mySnapshot?.currentSessionId ?? undefined,
        payload,
      });
    },
    [playerId, mySnapshot?.currentSessionId]
  );

  useEffect(() => {
    if (!hasJoined) return;
    const keys = new Set<string>();

    const updateKeyVec = () => {
      let vx = 0;
      let vy = 0;
      if (keys.has('arrowleft') || keys.has('a')) vx -= 1;
      if (keys.has('arrowright') || keys.has('d')) vx += 1;
      if (keys.has('arrowup') || keys.has('w')) vy -= 1;
      if (keys.has('arrowdown') || keys.has('s')) vy += 1;
      const len = Math.hypot(vx, vy);
      if (len > 1) {
        vx /= len;
        vy /= len;
      }
      setStickOffset({ x: vx * 36, y: vy * 36 });
      sendVector(vx, vy);
    };

    const onDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        if (!keys.has(k)) {
          keys.add(k);
          updateKeyVec();
        }
      }
      if (k === ' ' || k === 'enter') triggerAction('A');
      if (k === 'escape' || k === 'backspace') triggerAction('B');
    };

    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (keys.delete(k)) {
        updateKeyVec();
      }
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [hasJoined, sendVector, triggerAction]);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomCode.trim().length < 4) return;
    retroSfx.playConfirm();
    if (autoFullscreen && !isFullscreen) {
      void enterFullscreen();
    }
    setHasJoined(true);
  };

  const balance = mySnapshot?.balance ?? settings.startingMoney;
  const debt = mySnapshot?.debt ?? 0;
  const availableCredit = Math.max(0, settings.maxDebt - debt);
  const isEliminated = mySnapshot?.status === 'eliminated';
  const winnerInRoom = allPlayers.find((p) => p.status === 'winner');

  const activeStation = mySnapshot?.activeStationId
    ? GameRegistry.getStation(mySnapshot.activeStationId)
    : null;
  const nearbyStation = mySnapshot?.nearbyStationId
    ? GameRegistry.getStation(mySnapshot.nearbyStationId)
    : null;

  const isInCashier = mySnapshot?.activeStationId === 'cashier';
  const mySession =
    mySnapshot?.currentSessionId ? activeSessions[mySnapshot.currentSessionId] : undefined;

  const statusText = isEliminated
    ? 'Modo Espectador'
    : activeStation
      ? `En mesa: ${activeStation.name}`
      : nearbyStation
        ? `Frente a ${nearbyStation.name}`
        : 'En el Lobby';

  const sortedStandings = [...allPlayers].sort((a, b) => {
    if (a.status === 'eliminated' && b.status !== 'eliminated') return 1;
    if (b.status === 'eliminated' && a.status !== 'eliminated') return -1;
    return b.balance - b.debt - (a.balance - a.debt);
  });

  return (
    <div
      ref={controllerRootRef}
      className="h-[100dvh] w-screen overflow-hidden overscroll-none bg-[#14070B] text-[#FAF3E0] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
    >
      {!hasJoined ? (
        <div className="relative flex-1 min-h-0 w-full casino-carpet-bg overflow-y-auto touch-pan-y overscroll-contain flex flex-col items-center justify-center p-4">
          {/* Compact Top-Right Fullscreen Button on Join Screen */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                retroSfx.playButtonClick();
                void toggleFullscreen();
              }}
              aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
              title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
              className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg bg-[#1F0B12]/95 border border-[#D4A024] text-[#FACC15] active:scale-95 cursor-pointer shadow-lg"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span className="text-[11px] font-semibold hidden sm:inline">
                {isFullscreen ? 'Salir' : 'Pantalla Completa'}
              </span>
            </button>
          </div>

          {showIosInstallHint && (
            <div className="mb-3 max-w-md w-full bg-[#1F0B12] border border-[#D4A024] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs text-[#FEF08A]">
              <div className="flex items-center gap-2 min-w-0">
                <Share className="w-4 h-4 text-[#FACC15] shrink-0" />
                <span className="leading-snug">
                  Para pantalla completa total en iPhone, toca <strong>Compartir → Agregar a inicio</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={dismissIosTip}
                aria-label="Cerrar aviso"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded hover:bg-[#381421] text-[#E5D3B3] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <form
            onSubmit={handleJoinSubmit}
            className="snes-frame rounded-xl max-w-md w-full p-5 sm:p-6 flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#E5D3B3]">Control Móvil</p>
                <h1 className="font-pixel text-base text-[#FACC15] mt-0.5">
                  ROYAL PIXEL CASINO
                </h1>
              </div>
              <button
                type="button"
                onClick={onExitToStart}
                className="min-h-[44px] px-2 text-xs text-[#C4A882] hover:text-[#FAF3E0] underline cursor-pointer"
              >
                Inicio
              </button>
            </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="flex flex-col gap-1.5 sm:col-span-1">
              <span className="text-xs font-semibold text-[#E5D3B3]">Código Sala</span>
              <input
                type="text"
                maxLength={4}
                required
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                placeholder="ABCD"
                className="w-full h-11 px-3 rounded bg-[#14070B] border-2 border-[#8C6218] focus:border-[#FACC15] focus:outline-none font-mono-tabular text-base font-bold tracking-[0.2em] text-center text-[#FACC15] uppercase"
              />
            </label>

            <label className="flex flex-col gap-1.5 sm:col-span-2">
              <span className="text-xs font-semibold text-[#E5D3B3]">Tu Nombre</span>
              <input
                type="text"
                maxLength={14}
                required
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Escribe tu nombre"
                className="w-full h-11 px-3 rounded bg-[#14070B] border-2 border-[#8C6218] focus:border-[#FACC15] focus:outline-none text-sm font-medium text-[#FAF3E0]"
              />
            </label>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E5D3B3]">Elige tu personaje 16-bit</span>
              <span className="text-xs text-[#FACC15]">
                {AVATAR_PALETTES.find((p) => p.id === colorId)?.label}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {AVATAR_PALETTES.map((pal) => {
                const selected = pal.id === colorId;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => {
                      retroSfx.playButtonClick();
                      setColorId(pal.id);
                    }}
                    className={`min-h-[58px] rounded-lg p-2 flex flex-col items-center justify-center gap-1 border-2 cursor-pointer transition-transform active:scale-95 ${
                      selected
                        ? 'bg-[#381421] border-[#FACC15] shadow-[0_0_0_2px_rgba(250,204,21,0.25)]'
                        : 'bg-[#14070B] border-[#4A1C2A] hover:border-[#8C6218]'
                    }`}
                  >
                    <SpritePreview colorId={pal.id} animate={selected} scale={1.5} />
                  </button>
                );
              })}
            </div>
          </div>

          <label className="flex items-center justify-between gap-3 bg-[#14070B] border border-[#5C222E] rounded-lg px-3 py-2.5 cursor-pointer select-none">
            <span className="flex items-center gap-2 text-xs text-[#E5D3B3]">
              <Maximize2 className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
              <span>Activar Pantalla Completa al entrar</span>
            </span>
            <input
              type="checkbox"
              checked={autoFullscreen}
              onChange={(e) => setAutoFullscreen(e.target.checked)}
              className="w-4 h-4 accent-[#FACC15] cursor-pointer"
            />
          </label>

          <button
            type="submit"
            disabled={roomCode.trim().length < 4}
            className="w-full h-12 rounded-lg font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-50"
          >
            ENTRAR AL CASINO
          </button>
        </form>
      </div>
      ) : (
        <>
          {/* Compact Top HUD */}
          <header className="shrink-0 h-14 px-2.5 sm:px-3 bg-[#1F0B12] border-b-2 border-[#D4A024] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SpritePreview colorId={colorId} scale={1.3} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-[#FAF3E0] truncate max-w-[85px]">
                    {playerName || 'Jugador'}
                  </span>
                  <span className="text-[#78350F]" aria-hidden="true">·</span>
                  <span className="text-[11px] font-medium text-[#FACC15] truncate">
                    {statusText}
                  </span>
                </div>
                <div className="text-[10px] text-[#C4A882] flex items-center gap-1.5">
                  <Wifi className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    Sala {roomCode} ·{' '}
                    {transportState === 'connected-p2p'
                      ? 'P2P'
                      : transportState === 'connected-local'
                        ? 'Local'
                        : 'Conectando…'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="text-right flex flex-col items-end mr-0.5">
                <div className="flex items-center gap-1">
                  {debt > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-[#7C2D12] border border-[#F59E0B] text-[10px] font-mono-tabular font-bold text-[#FDE68A] whitespace-nowrap">
                      -${debt.toLocaleString()}
                    </span>
                  )}
                  <span className="font-mono-tabular text-sm font-bold text-[#34D399] leading-tight">
                    ${balance.toLocaleString()}
                  </span>
                </div>
                <div className="font-mono-tabular text-[10px] text-[#E5D3B3] leading-tight">
                  Meta ${settings.victoryGoal.toLocaleString()}
                </div>
              </div>

              {(mySnapshot?.activeStationId || mySnapshot?.currentSessionId) && (
                <button
                  type="button"
                  onClick={() => triggerAction('B')}
                  aria-label="Salir de la mesa y volver al lobby"
                  title="Salir de la mesa y volver al lobby"
                  className="min-h-[44px] px-2.5 flex items-center justify-center gap-1 rounded bg-[#9F1239] border border-[#FDA4AF] text-[#FFE4E6] text-xs font-bold active:scale-95 cursor-pointer shadow-md"
                >
                  <LogOut className="w-3.5 h-3.5 rotate-180" />
                  <span className="hidden sm:inline">Lobby</span>
                  <span className="sm:hidden">Salir</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  retroSfx.playButtonClick();
                  connectorRef.current?.destroy();
                  setHasJoined(false);
                }}
                aria-label="Desconectar"
                title="Desconectar"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded bg-[#381421] border border-[#8C6218] text-[#FAF3E0] active:scale-95 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  retroSfx.playButtonClick();
                  void toggleFullscreen();
                }}
                aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded border active:scale-95 cursor-pointer ${
                  isFullscreen
                    ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                    : 'bg-[#2C111B] border-[#8C6218] text-[#FACC15]'
                }`}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Dismissible iOS Safari Fullscreen Install Tip */}
          {showIosInstallHint && (
            <div className="shrink-0 bg-[#1F0B12] border-b border-[#8C6218] px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-[#FEF08A]">
              <div className="flex items-center gap-2 min-w-0">
                <Share className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
                <span className="leading-snug">
                  Para pantalla completa total en iPhone, toca <strong>Compartir → Agregar a inicio</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={dismissIosTip}
                aria-label="Cerrar aviso"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded hover:bg-[#381421] text-[#E5D3B3] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

      {/* Closed Room Alert */}
      {roomClosed ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
          <p className="font-pixel text-sm text-[#FACC15]">SALA CERRADA</p>
          <p className="text-sm text-[#E5D3B3]">El anfitrión cerró la partida de Royal Pixel Casino.</p>
          <button
            type="button"
            onClick={onExitToStart}
            className="px-5 py-3 rounded font-semibold text-xs snes-button-gold cursor-pointer"
          >
            Volver al Inicio
          </button>
        </div>
      ) : isEliminated ? (
        /* SPECTATOR MODE */
        <main className="flex-1 min-h-0 p-4 flex flex-col gap-4 overflow-y-auto casino-carpet-bg">
          <div className="snes-frame rounded-xl p-5 flex flex-col items-center text-center gap-3 border-[#EF4444]">
            <ShieldAlert className="w-9 h-9 text-[#FDA4AF]" />
            <h2 className="font-pixel text-sm text-[#FDA4AF]">MODO ESPECTADOR</h2>
            <p className="text-sm font-semibold text-[#FAF3E0]">
              Fuiste expulsado del casino por falta de pago
            </p>
            <p className="text-xs text-[#E5D3B3]">
              El guardia te escoltó hasta la salida. Puedes seguir la clasificación en vivo hasta que inicie una nueva partida.
            </p>
          </div>

          <section className="snes-frame-emerald rounded-xl p-4 flex-1 min-h-0 flex flex-col gap-3">
            <div className="flex items-center justify-between text-xs text-[#A7F3D0]">
              <span className="font-semibold">Tabla de Posiciones en Vivo</span>
              <span className="font-mono-tabular">Meta: ${settings.victoryGoal.toLocaleString()}</span>
            </div>

            <div className="space-y-2 overflow-y-auto pr-1">
              {sortedStandings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 rounded px-3 py-2 border ${
                    p.status === 'eliminated'
                      ? 'bg-[#1B0910]/60 border-[#4A1C2A] opacity-60'
                      : 'bg-[#062415] border-[#166534]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular text-xs text-[#FACC15] w-4">{idx + 1}.</span>
                    <SpritePreview colorId={p.colorId} scale={1.2} />
                    <span className="text-xs font-semibold truncate text-[#FAF3E0]">
                      {p.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.debt > 0 && (
                      <span className="text-[10px] font-mono-tabular text-[#FBBF24]">
                        -${p.debt.toLocaleString()}
                      </span>
                    )}
                    <span className="text-xs font-mono-tabular font-bold text-[#34D399]">
                      ${p.balance.toLocaleString()}
                    </span>
                    {p.status === 'eliminated' && (
                      <span className="text-[10px] text-[#FDA4AF]">Fuera</span>
                    )}
                    {p.status === 'winner' && (
                      <Trophy className="w-3.5 h-3.5 text-[#FACC15]" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </main>
      ) : winnerInRoom ? (
        /* WINNER SUMMARY */
        <main className="flex-1 min-h-0 p-5 flex flex-col items-center justify-center text-center gap-4 casino-carpet-bg">
          <div className="snes-frame rounded-xl p-6 max-w-sm w-full flex flex-col items-center gap-3">
            <Trophy className="w-9 h-9 text-[#FACC15]" />
            <h2 className="font-pixel text-sm text-[#FACC15]">
              {winnerInRoom.id === playerId
                ? '¡GANASTE LA PARTIDA!'
                : `¡${winnerInRoom.name} GANÓ!`}
            </h2>
            <p className="text-xs text-[#E5D3B3]">
              Saldo libre de deuda: ${winnerInRoom.balance.toLocaleString()}
            </p>
            <p className="text-xs text-[#A7F3D0]">
              Esperando a que el anfitrión inicie una Nueva Partida en la pantalla principal.
            </p>
          </div>
        </main>
      ) : isInCashier ? (
        /* MOBILE CASHIER / LOAN WINDOW */
        <main className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-3 casino-carpet-bg overflow-y-auto touch-pan-y overscroll-contain">
          <div className="snes-frame rounded-xl p-4 flex flex-col gap-4 max-w-lg w-full mx-auto my-auto">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] text-[#FDE68A]">Ventanilla de Préstamos</p>
                <h2 className="font-pixel text-sm text-[#FACC15] mt-0.5">CAJERO DEL CASINO</h2>
              </div>
              <Coins className="w-6 h-6 text-[#FACC15] shrink-0" />
            </div>

            <div className="grid grid-cols-3 gap-2 bg-[#14070B] border border-[#5C222E] rounded-lg p-2.5 text-center">
              <div>
                <div className="text-[10px] text-[#C4A882]">Saldo actual</div>
                <div className="font-mono-tabular text-sm font-bold text-[#34D399]">
                  ${balance.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#C4A882]">Deuda actual</div>
                <div className="font-mono-tabular text-sm font-bold text-[#FBBF24]">
                  -${debt.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#C4A882]">Cupo libre</div>
                <div className="font-mono-tabular text-sm font-bold text-[#FAF3E0]">
                  ${availableCredit.toLocaleString()}
                </div>
              </div>
            </div>

            <p className="text-xs text-[#E5D3B3] bg-[#2C111B] border border-[#8C6218] rounded p-2.5">
              Se descontará el <strong className="text-[#FACC15]">{settings.repaymentPercentage}%</strong> de cada ganancia hasta liquidar tu deuda.
            </p>

            {notification && (
              <div className="text-xs bg-[#0B3B24] border border-[#166534] rounded px-3 py-2 text-[#FEF08A]">
                {notification.text}
              </div>
            )}

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={availableCredit < 250}
                  onClick={() => {
                    retroSfx.playButtonClick();
                    connectorRef.current?.send({ type: 'REQUEST_LOAN', playerId, amount: 250 });
                  }}
                  className="min-h-[46px] rounded text-xs font-bold snes-button-gold cursor-pointer disabled:opacity-40"
                >
                  Pedir $250
                </button>
                <button
                  type="button"
                  disabled={availableCredit < 500}
                  onClick={() => {
                    retroSfx.playButtonClick();
                    connectorRef.current?.send({ type: 'REQUEST_LOAN', playerId, amount: 500 });
                  }}
                  className="min-h-[46px] rounded text-xs font-bold snes-button-gold cursor-pointer disabled:opacity-40"
                >
                  Pedir $500
                </button>
              </div>
              <button
                type="button"
                disabled={availableCredit <= 0}
                onClick={() => {
                  retroSfx.playButtonClick();
                  connectorRef.current?.send({
                    type: 'REQUEST_LOAN',
                    playerId,
                    amount: availableCredit,
                  });
                }}
                className="w-full min-h-[46px] rounded text-xs font-bold snes-button-emerald cursor-pointer disabled:opacity-40"
              >
                Máximo Disponible (${availableCredit.toLocaleString()})
              </button>

              {debt > 0 && balance > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    retroSfx.playButtonClick();
                    connectorRef.current?.send({
                      type: 'PAY_DEBT',
                      playerId,
                      amount: Math.min(debt, balance),
                    });
                  }}
                  className="w-full min-h-[44px] rounded text-xs font-semibold bg-[#1B3A2B] border border-[#34D399] text-[#A7F3D0] cursor-pointer"
                >
                  Abonar Deuda (${Math.min(debt, balance).toLocaleString()})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => triggerAction('B')}
              className="w-full min-h-[46px] rounded text-xs font-bold snes-button-velvet cursor-pointer"
            >
              Volver al Lobby (B)
            </button>
          </div>
        </main>
      ) : mySession ? (
        /* ACTIVE MINIGAME MOBILE CONTROLLER (Isolated per currentSessionId) */
        <main className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col justify-between gap-3 casino-carpet-bg overflow-y-auto touch-pan-y overscroll-contain">
          <div className="snes-frame rounded-xl p-4 flex flex-col gap-3 max-w-lg w-full mx-auto my-auto">
            <div className="flex items-center justify-between gap-2 border-b border-[#5C222E] pb-2">
              <h2 className="font-pixel text-xs sm:text-sm text-[#FACC15]">
                {activeStation?.name.toUpperCase()}
              </h2>
              <span className="font-pixel text-[10px] text-[#A7F3D0]">
                {activeStation?.badgeCode}
              </span>
            </div>

            {notification && (
              <div
                className={`text-xs rounded px-3 py-2 border ${
                  notification.tone === 'gold'
                    ? 'bg-[#0B3B24] border-[#FACC15] text-[#FEF08A]'
                    : notification.tone === 'alert'
                      ? 'bg-[#4C0519] border-[#FB7185] text-[#FFE4E6]'
                      : 'bg-[#14070B] border-[#5C222E] text-[#FAF3E0]'
                }`}
              >
                {notification.text}
              </div>
            )}

            {mySession.data.gameType === 'slots' && (
              <SlotsControllerView
                state={mySession.data.state}
                playerBalance={balance}
                handheldMode={true}
                onSpin={(betAmount) =>
                  sendGameAction('slots', { game: 'slots', action: 'spin', betAmount })
                }
                onExit={() => triggerAction('B')}
              />
            )}

            {mySession.data.gameType === 'high_low' && (
              <HiLoControllerView
                state={mySession.data.state}
                playerId={playerId}
                playerBalance={balance}
                handheldMode={true}
                onStart={(betAmount) =>
                  sendGameAction('high_low', { game: 'high_low', action: 'start', betAmount })
                }
                onGuess={(choice) =>
                  sendGameAction('high_low', { game: 'high_low', action: 'guess', choice })
                }
                onCashout={() =>
                  sendGameAction('high_low', { game: 'high_low', action: 'cashout' })
                }
                onExit={() => triggerAction('B')}
              />
            )}

            {mySession.data.gameType === 'blackjack' && (
              <BlackjackControllerView
                state={mySession.data.state}
                playerId={playerId}
                playerBalance={balance}
                onBet={(amount) =>
                  sendGameAction('blackjack', { game: 'blackjack', action: 'bet', amount })
                }
                onHit={() =>
                  sendGameAction('blackjack', { game: 'blackjack', action: 'hit' })
                }
                onStand={() =>
                  sendGameAction('blackjack', { game: 'blackjack', action: 'stand' })
                }
                onDouble={() =>
                  sendGameAction('blackjack', { game: 'blackjack', action: 'double' })
                }
                onNewHand={() =>
                  sendGameAction('blackjack', { game: 'blackjack', action: 'new_hand' })
                }
                onExit={() => triggerAction('B')}
              />
            )}

            {mySession.data.gameType === 'roulette' && (
              <RouletteControllerView
                state={mySession.data.state}
                playerId={playerId}
                playerBalance={balance}
                onPlaceBet={(kind, amount, number) =>
                  sendGameAction('roulette', {
                    game: 'roulette',
                    action: 'place_bet',
                    kind,
                    amount,
                    number,
                  })
                }
                onClearBets={() =>
                  sendGameAction('roulette', { game: 'roulette', action: 'clear_bets' })
                }
                onReady={() =>
                  sendGameAction('roulette', { game: 'roulette', action: 'ready' })
                }
                onExit={() => triggerAction('B')}
              />
            )}

            {mySession.data.gameType === 'horse_racing' && (
              <HorseRacingControllerView
                state={mySession.data.state}
                playerId={playerId}
                playerBalance={balance}
                onPlaceBet={(horseId, amount) =>
                  sendGameAction('horse_racing', {
                    game: 'horse_racing',
                    action: 'place_bet',
                    horseId,
                    amount,
                  })
                }
                onExit={() => triggerAction('B')}
              />
            )}

            {mySession.data.gameType === 'poker' && (
              <PokerControllerView
                state={mySession.data.state}
                playerId={playerId}
                playerBalance={balance}
                privateCards={privatePokerCards}
                onSetBlinds={(smallBlind) =>
                  sendGameAction('poker', { game: 'poker', action: 'set_blinds', smallBlind })
                }
                onAddBot={() =>
                  sendGameAction('poker', { game: 'poker', action: 'add_bot' })
                }
                onRemoveBots={() =>
                  sendGameAction('poker', { game: 'poker', action: 'remove_bots' })
                }
                onStartHand={() =>
                  sendGameAction('poker', { game: 'poker', action: 'start_hand' })
                }
                onCheckCall={() =>
                  sendGameAction('poker', { game: 'poker', action: 'check_call' })
                }
                onRaise={(amount) =>
                  sendGameAction('poker', { game: 'poker', action: 'raise', amount })
                }
                onAllIn={() =>
                  sendGameAction('poker', { game: 'poker', action: 'all_in' })
                }
                onFold={() =>
                  sendGameAction('poker', { game: 'poker', action: 'fold' })
                }
                onExit={() => triggerAction('B')}
              />
            )}

            {mySession.data.gameType === 'truco' && (
              <TrucoControllerView
                state={mySession.data.state}
                playerId={playerId}
                playerBalance={balance}
                privateCards={privateTrucoCards}
                envidoScore={privateEnvidoScore}
                onConfigure={(m, targetPoints, entryAnte) =>
                  sendGameAction('truco', {
                    game: 'truco',
                    action: 'configure',
                    mode: m,
                    targetPoints,
                    entryAnte,
                  })
                }
                onAddBot={() =>
                  sendGameAction('truco', { game: 'truco', action: 'add_bot' })
                }
                onRemoveBots={() =>
                  sendGameAction('truco', { game: 'truco', action: 'remove_bots' })
                }
                onStartMatch={() =>
                  sendGameAction('truco', { game: 'truco', action: 'start_match' })
                }
                onPlayCard={(cardIndex) =>
                  sendGameAction('truco', { game: 'truco', action: 'play_card', cardIndex })
                }
                onCallEnvido={(kind) =>
                  sendGameAction('truco', { game: 'truco', action: 'call_envido', kind })
                }
                onCallTruco={(kind) =>
                  sendGameAction('truco', { game: 'truco', action: 'call_truco', kind })
                }
                onRespondCall={(accept) =>
                  sendGameAction('truco', { game: 'truco', action: 'respond_call', accept })
                }
                onFold={() =>
                  sendGameAction('truco', { game: 'truco', action: 'fold' })
                }
                onExit={() => triggerAction('B')}
              />
            )}
          </div>
        </main>
      ) : (
        /* Adaptive Portrait / Landscape SNES Gamepad Layout (Lobby Exploration) */
        <main className="flex-1 min-h-0 p-3 sm:p-5 flex flex-col landscape:flex-row items-center justify-between gap-3 casino-carpet-bg no-touch-scroll">
          <section className="w-full landscape:order-2 landscape:flex-1 landscape:max-w-xs shrink-0 snes-frame-emerald rounded-xl p-3 flex flex-col justify-between gap-2 min-h-[86px] landscape:min-h-[170px]">
            <div className="flex items-center justify-between text-[11px] text-[#A7F3D0]">
              <span className="font-semibold">Cartas y Avisos</span>
              <span className="font-mono-tabular text-[#FACC15]">
                {activeStation ? activeStation.badgeCode : nearbyStation ? nearbyStation.badgeCode : 'LOBBY'}
              </span>
            </div>

            <div className="text-xs text-[#FAF3E0] leading-snug">
              {balance <= 0 && availableCredit > 0 ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#FDE68A] font-semibold">
                    Saldo en $0. Cupo: ${availableCredit.toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      retroSfx.playConfirm();
                      connectorRef.current?.send({ type: 'OPEN_CASHIER', playerId });
                    }}
                    className="px-3 py-1.5 rounded text-xs font-bold snes-button-gold shrink-0 cursor-pointer"
                  >
                    Ir al Cajero
                  </button>
                </div>
              ) : activeStation ? (
                <span>
                  Estás en <strong className="text-[#FACC15]">{activeStation.name}</strong>. Pulsa{' '}
                  <strong>B</strong> para volver al salón principal.
                </span>
              ) : nearbyStation ? (
                <span className="text-[#FEF08A] font-semibold">
                  Frente a {nearbyStation.name}: pulsa el botón A para entrar a la mesa.
                </span>
              ) : notification ? (
                <span
                  className={
                    notification.tone === 'gold'
                      ? 'text-[#FACC15]'
                      : notification.tone === 'alert'
                        ? 'text-[#FDA4AF]'
                        : 'text-[#ECFDF5]'
                  }
                >
                  {notification.text}
                </span>
              ) : (
                <span className="text-[#A7F3D0]">
                  Usa el joystick para caminar por el casino y acércate a una mesa.
                </span>
              )}
            </div>

            <div className="hidden landscape:flex items-center justify-center border border-dashed border-[#166534] rounded py-3 text-[11px] text-[#6EE7B7]">
              Espacio reservado para cartas privadas
            </div>
          </section>

          <div className="w-full flex-1 landscape:contents flex items-center justify-between gap-2 min-h-0">
            {/* Left Side: Virtual Joystick */}
            <div className="landscape:order-1 flex flex-col items-center justify-center">
              <div
                ref={joyBaseRef}
                onPointerDown={handleJoyPointerDown}
                onPointerMove={handleJoyPointerMove}
                onPointerUp={handleJoyPointerEnd}
                onPointerCancel={handleJoyPointerEnd}
                className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-full bg-[#1C0A11] border-4 border-[#D4A024] shadow-[inset_0_0_24px_rgba(0,0,0,0.85),0_6px_0_#0A0306] flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
              >
                <div className="pointer-events-none absolute inset-3 rounded-full border border-[#5C222E]" />
                <span className="pointer-events-none absolute top-2 text-[10px] font-pixel text-[#8C6218]">▲</span>
                <span className="pointer-events-none absolute bottom-2 text-[10px] font-pixel text-[#8C6218]">▼</span>
                <span className="pointer-events-none absolute left-2.5 text-[10px] font-pixel text-[#8C6218]">◀</span>
                <span className="pointer-events-none absolute right-2.5 text-[10px] font-pixel text-[#8C6218]">▶</span>

                <div
                  style={{
                    transform: `translate3d(${stickOffset.x}px, ${stickOffset.y}px, 0)`,
                  }}
                  className="pointer-events-none w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b from-[#FACC15] to-[#B45309] border-2 border-[#FEF08A] shadow-[0_4px_0_#451A03,0_8px_16px_rgba(0,0,0,0.6)] flex items-center justify-center"
                >
                  <div className="w-6 h-6 rounded-full bg-[#78350F]/40 border border-[#FEF08A]/50" />
                </div>
              </div>
              <span className="mt-2 text-[11px] font-medium text-[#C4A882]">Mover</span>
            </div>

            {/* Right Side: SNES A & B Buttons */}
            <div className="landscape:order-3 flex items-end gap-3 sm:gap-5 pr-1">
              <div className="flex flex-col items-center gap-1.5 translate-y-4">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerAction('B');
                  }}
                  className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full font-pixel text-xl sm:text-2xl flex items-center justify-center border-2 border-[#FDA4AF] cursor-pointer transition-transform ${
                    activeStation
                      ? 'bg-gradient-to-b from-[#E11D48] to-[#881337] text-white shadow-[0_5px_0_#4C0519]'
                      : 'bg-gradient-to-b from-[#9F1239] to-[#4C0519] text-[#FFE4E6] shadow-[0_5px_0_#26030D]'
                  } ${pressedBtn === 'B' ? 'translate-y-1 shadow-[0_1px_0_#26030D]' : ''}`}
                >
                  B
                </button>
                <span className="text-[11px] font-medium text-[#FDA4AF]">Salir</span>
              </div>

              <div className="flex flex-col items-center gap-1.5 -translate-y-3">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    triggerAction('A');
                  }}
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full font-pixel text-2xl sm:text-3xl flex items-center justify-center border-2 cursor-pointer transition-transform ${
                    nearbyStation && !activeStation
                      ? 'bg-gradient-to-b from-[#FDE047] to-[#CA8A04] border-[#FFFFFF] text-[#14070B] shadow-[0_6px_0_#713F12,0_0_24px_rgba(250,204,21,0.5)]'
                      : 'bg-gradient-to-b from-[#10B981] to-[#065F46] border-[#FACC15] text-[#FAF3E0] shadow-[0_6px_0_#022C22]'
                  } ${pressedBtn === 'A' ? 'translate-y-1 shadow-[0_2px_0_#022C22]' : ''}`}
                >
                  A
                </button>
                <span className="text-[11px] font-semibold text-[#FACC15]">
                  {nearbyStation && !activeStation ? 'Entrar' : 'Acción'}
                </span>
              </div>
            </div>
          </div>
        </main>
      )}
        </>
      )}
    </div>
  );
}
