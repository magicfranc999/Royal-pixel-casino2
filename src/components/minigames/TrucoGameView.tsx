import { useState } from 'react';
import { Bot, Eye, EyeOff, Plus, Trash2, Trophy } from 'lucide-react';
import { formatTrucoCallLabel } from '../../game/trucoRules';
import {
  EnvidoCallKind,
  SpanishCard,
  TrucoCallKind,
  TrucoGameState,
  TrucoMode,
} from '../../types/minigames';
import { SpritePreview } from '../SpritePreview';
import { SpanishPixelCard } from './SpanishPixelCard';

function MatchstickGroup({ count }: { count: number }) {
  // Draws 1..5 pixel-art matchsticks (4 sides of a square + 1 diagonal)
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 pixelated" shapeRendering="crispEdges">
      {/* 1: Left vertical */}
      {count >= 1 && (
        <>
          <rect x="3" y="4" width="2" height="16" fill="#FDE68A" />
          <rect x="3" y="3" width="2" height="3" fill="#EF4444" />
        </>
      )}
      {/* 2: Top horizontal */}
      {count >= 2 && (
        <>
          <rect x="5" y="4" width="15" height="2" fill="#FDE68A" />
          <rect x="18" y="4" width="3" height="2" fill="#EF4444" />
        </>
      )}
      {/* 3: Right vertical */}
      {count >= 3 && (
        <>
          <rect x="19" y="6" width="2" height="14" fill="#FDE68A" />
          <rect x="19" y="18" width="2" height="3" fill="#EF4444" />
        </>
      )}
      {/* 4: Bottom horizontal */}
      {count >= 4 && (
        <>
          <rect x="5" y="18" width="14" height="2" fill="#FDE68A" />
          <rect x="3" y="18" width="3" height="2" fill="#EF4444" />
        </>
      )}
      {/* 5: Diagonal */}
      {count >= 5 && (
        <>
          <line
            x1="5"
            y1="19"
            x2="19"
            y2="5"
            stroke="#FACC15"
            strokeWidth="2.2"
            strokeLinecap="square"
          />
          <rect x="17" y="5" width="3" height="3" fill="#DC2626" />
        </>
      )}
    </svg>
  );
}

function MatchstickScoreboard({
  teamAScore,
  teamBScore,
  targetPoints,
}: {
  teamAScore: number;
  teamBScore: number;
  targetPoints: 15 | 30;
}) {
  const renderGroups = (score: number) => {
    const capped = Math.min(score, targetPoints);
    const groups: number[] = [];
    let rem = capped;
    while (rem > 0) {
      const take = Math.min(5, rem);
      groups.push(take);
      rem -= take;
    }
    if (groups.length === 0) {
      return <span className="text-[10px] text-[#6EE7B7]">0 pts</span>;
    }
    return (
      <div className="flex flex-wrap items-center gap-1">
        {groups.map((cnt, i) => (
          <div key={i} className="flex items-center">
            <MatchstickGroup count={cnt} />
            {targetPoints === 30 && i === 2 && groups.length > 3 && (
              <span className="h-5 w-0.5 bg-[#D4A024] mx-1" title="Buenas" />
            )}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="bg-[#14070B] border-2 border-[#D4A024] rounded-xl p-3 grid grid-cols-2 gap-3">
      <div className="space-y-1.5 border-r border-[#4A1C2A] pr-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-pixel text-[10px] text-[#38BDF8]">EQUIPO A</span>
          <span className="font-mono-tabular font-bold text-[#FACC15]">
            {teamAScore}/{targetPoints}
          </span>
        </div>
        {renderGroups(teamAScore)}
      </div>
      <div className="space-y-1.5 pl-1">
        <div className="flex items-center justify-between text-xs">
          <span className="font-pixel text-[10px] text-[#FB7185]">EQUIPO B</span>
          <span className="font-mono-tabular font-bold text-[#FACC15]">
            {teamBScore}/{targetPoints}
          </span>
        </div>
        {renderGroups(teamBScore)}
      </div>
    </div>
  );
}

interface TrucoHostViewProps {
  state: TrucoGameState;
  isSolo?: boolean;
  soloCards?: SpanishCard[];
  soloEnvido?: number;
  onPlaySoloCard?: (cardIndex: number) => void;
}

export function TrucoHostView({
  state,
  isSolo = false,
  soloCards = [],
  soloEnvido = 0,
  onPlaySoloCard,
}: TrucoHostViewProps) {
  const [peekSolo, setPeekSolo] = useState(false);

  const trucoLevelLabel =
    state.trucoLevel === 4
      ? 'VALE CUATRO (4 pts)'
      : state.trucoLevel === 3
        ? 'RETRUCO (3 pts)'
        : state.trucoLevel === 2
          ? 'TRUCO (2 pts)'
          : 'MANO COMÚN (1 pt)';

  const isSoloTurn =
    isSolo &&
    state.phase === 'playing' &&
    state.pendingCall === null &&
    state.seats[state.turnSeatIndex] &&
    !state.seats[state.turnSeatIndex].isBot;

  return (
    <div className="vga-table vga-notch-md p-4 sm:p-5 flex flex-col gap-4">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-[#166534] pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-pixel text-[#FACC15]">TRUCO ARGENTINO</span>
          <span className="px-2 py-0.5 rounded bg-[#062415] border border-[#166534] font-mono-tabular text-[11px] text-[#A7F3D0]">
            {state.mode.toUpperCase()} · A {state.targetPoints} pts
          </span>
          <span className="px-2 py-0.5 rounded bg-[#14070B] border border-[#D4A024] font-mono-tabular text-[11px] font-bold text-[#FACC15]">
            Pozo ${state.pot > 0 ? state.pot.toLocaleString() : state.entryAnte * (state.mode === '1v1' ? 2 : 4)}
          </span>
          {state.phase === 'playing' && (
            <span className="px-2 py-0.5 rounded bg-[#78350F] border border-[#FACC15] font-pixel text-[9px] text-[#FEF08A]">
              {trucoLevelLabel}
            </span>
          )}
        </div>

        <span className="text-[#ECFDF5] font-medium">{state.statusMessage}</span>
      </div>

      {/* Pizarrón de Fósforos */}
      <MatchstickScoreboard
        teamAScore={state.teamAScore}
        teamBScore={state.teamBScore}
        targetPoints={state.targetPoints}
      />

      {/* Match Winner Banner */}
      {state.phase === 'match_over' && state.winnerTeam && (
        <div className="bg-[#14532D] border-2 border-[#FACC15] rounded-xl p-3 flex items-center justify-center gap-3 text-center">
          <Trophy className="w-5 h-5 text-[#FACC15]" />
          <span className="font-pixel text-xs sm:text-sm text-[#FACC15]">
            ¡EQUIPO {state.winnerTeam} CAMPEÓN DEL TRUCO! ({state.teamAScore} - {state.teamBScore})
          </span>
        </div>
      )}

      {/* Main Truco Table: 1ra, 2da y 3ra Mano Card Zones */}
      <div className="grid grid-cols-3 gap-2.5">
        {([0, 1, 2] as const).map((rIdx) => {
          const played = state.roundsPlayed[rIdx] ?? [];
          const winner = state.roundWinners[rIdx];
          const isCurrent = state.phase === 'playing' && state.currentRound === rIdx;

          return (
            <div
              key={`truco-round-${rIdx}`}
              className={`rounded-xl border-2 p-2.5 min-h-[126px] flex flex-col justify-between gap-2 ${
                isCurrent
                  ? 'bg-[#0B462B] border-[#FACC15]'
                  : 'bg-[#062415]/80 border-[#166534]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-pixel text-[9px] text-[#FDE68A]">
                  {rIdx + 1}ª MANO
                </span>
                {winner && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                      winner === 'tie'
                        ? 'bg-[#334155] text-[#E2E8F0]'
                        : winner === 'A'
                          ? 'bg-[#0369A1] text-[#E0F2FE]'
                          : 'bg-[#9F1239] text-[#FFE4E6]'
                    }`}
                  >
                    {winner === 'tie' ? 'PARDA' : `Eq. ${winner}`}
                  </span>
                )}
              </div>

              {played.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-[10px] text-[#6EE7B7]/60">
                  Sin cartas
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {played.map((pc, idx) => (
                    <div key={`${pc.playerId}-${idx}`} className="flex flex-col items-center gap-1">
                      <SpanishPixelCard card={pc.card} size="sm" />
                      <span
                        className={`text-[9px] font-bold px-1 rounded ${
                          pc.team === 'A'
                            ? 'bg-[#0C4A6E] text-[#BAE6FD]'
                            : 'bg-[#4C0519] text-[#FECDD3]'
                        }`}
                      >
                        {pc.playerName.slice(0, 8)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Player Seats + Speech Bubbles (Cards stay hidden face-down on TV) */}
      <div className={`grid gap-2.5 ${state.mode === '1v1' ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-4'}`}>
        {state.seats.length === 0 ? (
          <div className="col-span-full rounded-xl border border-dashed border-[#166534] bg-[#062415]/40 p-4 text-center text-xs text-[#A7F3D0]">
            Esperando jugadores en la mesa de Truco…
          </div>
        ) : (
          state.seats.map((seat, idx) => {
            const isMano = state.phase !== 'lobby' && state.manoSeatIndex === idx;
            const isTurn =
              state.phase === 'playing' &&
              state.pendingCall === null &&
              state.turnSeatIndex === idx;

            return (
              <div
                key={seat.playerId}
                className={`relative rounded-xl border-2 p-2.5 flex flex-col justify-between gap-2 ${
                  isTurn
                    ? 'bg-[#0F5132] border-[#FACC15]'
                    : seat.team === 'A'
                      ? 'bg-[#082F49]/70 border-[#0284C7]'
                      : 'bg-[#3B0A18]/70 border-[#BE123C]'
                }`}
              >
                {/* Animated Speech Bubble for calls */}
                {seat.speechBubble && (
                  <div className="absolute -top-3 right-2 z-10 px-2.5 py-1 rounded-lg bg-[#FFFBEB] border-2 border-[#D4A024] text-[#14070B] font-pixel text-[9px] shadow-lg animate-bounce">
                    {seat.speechBubble}
                  </div>
                )}

                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <SpritePreview colorId={seat.colorId} scale={1.1} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#FAF3E0] truncate flex items-center gap-1">
                        <span>{seat.playerName}</span>
                        {seat.isBot && <Bot className="w-3 h-3 text-[#CBD5E1] shrink-0" />}
                      </div>
                      <div className="text-[10px] text-[#E5D3B3]">
                        Equipo {seat.team}
                      </div>
                    </div>
                  </div>
                  {isMano && (
                    <span className="px-1.5 py-0.5 rounded bg-[#FACC15] text-[#14070B] font-pixel text-[8px] shrink-0">
                      MANO
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-center gap-1 min-h-[44px]">
                  {Array.from({ length: seat.cardCount }).map((_, ci) => (
                    <SpanishPixelCard key={`${seat.playerId}-back-${ci}`} faceDown size="sm" />
                  ))}
                  {seat.cardCount === 0 && state.phase === 'playing' && (
                    <span className="text-[10px] text-[#A7F3D0]">Sin cartas</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* 1-Player PC Hold-to-Peek Corner Overlay */}
      {isSolo && soloCards.length > 0 && state.phase === 'playing' && (
        <div className="flex flex-wrap items-end justify-end gap-3 pt-1">
          {peekSolo && (
            <div className="bg-[#14070B] border-2 border-[#FACC15] rounded-xl p-2.5 flex items-center gap-2.5 shadow-xl">
              <div className="flex items-center gap-1.5">
                {soloCards.map((c, idx) => (
                  <SpanishPixelCard
                    key={`solo-truco-peek-${idx}`}
                    card={c}
                    size="sm"
                    onClick={onPlaySoloCard ? () => onPlaySoloCard(idx) : undefined}
                    disabled={!isSoloTurn}
                    highlight={isSoloTurn}
                  />
                ))}
              </div>
              <div className="text-right pl-1 border-l border-[#5C222E]">
                <div className="text-[10px] text-[#C4A882]">Envido</div>
                <div className="font-mono-tabular text-base font-bold text-[#FACC15]">
                  {soloEnvido}
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onPointerDown={() => setPeekSolo(true)}
            onPointerUp={() => setPeekSolo(false)}
            onPointerLeave={() => setPeekSolo(false)}
            onPointerCancel={() => setPeekSolo(false)}
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold snes-button-gold flex items-center gap-2 cursor-pointer select-none touch-none"
          >
            {peekSolo ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>Mantener presionado para ver mis cartas</span>
          </button>
        </div>
      )}
    </div>
  );
}

interface TrucoControllerViewProps {
  state: TrucoGameState;
  playerId: string;
  playerBalance: number;
  privateCards: SpanishCard[];
  envidoScore: number;
  hideCardsInPanel?: boolean;
  onConfigure: (mode: TrucoMode, targetPoints: 15 | 30, entryAnte: number) => void;
  onAddBot: () => void;
  onRemoveBots: () => void;
  onStartMatch: () => void;
  onPlayCard: (cardIndex: number) => void;
  onCallEnvido: (kind: EnvidoCallKind) => void;
  onCallTruco: (kind: TrucoCallKind) => void;
  onRespondCall: (accept: boolean) => void;
  onFold: () => void;
  onExit: () => void;
}

export function TrucoControllerView({
  state,
  playerId,
  playerBalance,
  privateCards,
  envidoScore,
  hideCardsInPanel = false,
  onConfigure,
  onAddBot,
  onRemoveBots,
  onStartMatch,
  onPlayCard,
  onCallEnvido,
  onCallTruco,
  onRespondCall,
  onFold,
  onExit,
}: TrucoControllerViewProps) {
  const [covered, setCovered] = useState(false);

  const mySeatIdx = state.seats.findIndex((s) => s.playerId === playerId);
  const mySeat = mySeatIdx >= 0 ? state.seats[mySeatIdx] : undefined;
  const requiredSeats = state.mode === '1v1' ? 2 : 4;
  const botCount = state.seats.filter((s) => s.isBot).length;

  const isMyTurn =
    state.phase === 'playing' &&
    state.pendingCall === null &&
    state.turnSeatIndex === mySeatIdx;

  const mustRespond =
    state.phase === 'playing' &&
    state.pendingCall !== null &&
    mySeat !== undefined &&
    state.pendingCall.targetTeam === mySeat.team;

  const canExit =
    !mySeat || state.phase === 'lobby' || state.phase === 'match_over';

  if (state.phase === 'lobby' || state.phase === 'match_over') {
    return (
      <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
        {state.phase === 'match_over' && state.winnerTeam && (
          <div className="bg-[#0B3B24] border border-[#FACC15] rounded-lg p-3 text-center">
            <p className="font-pixel text-xs text-[#FACC15]">
              {mySeat?.team === state.winnerTeam
                ? '¡GANASTE EL PARTIDO!'
                : `GANÓ EQUIPO ${state.winnerTeam}`}
            </p>
            <p className="text-xs text-[#E5D3B3] mt-1">
              Resultado: Eq. A {state.teamAScore} — Eq. B {state.teamBScore}
            </p>
          </div>
        )}

        <div className="bg-[#062415] border border-[#166534] rounded-lg p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            {(['1v1', '2v2'] as TrucoMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onConfigure(m, state.targetPoints, state.entryAnte)}
                className={`min-h-[40px] rounded font-pixel text-[11px] border-2 cursor-pointer ${
                  state.mode === m
                    ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                    : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
                }`}
              >
                {m.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {([15, 30] as const).map((pts) => (
              <button
                key={pts}
                type="button"
                onClick={() => onConfigure(state.mode, pts, state.entryAnte)}
                className={`min-h-[40px] rounded font-mono-tabular text-xs font-bold border-2 cursor-pointer ${
                  state.targetPoints === pts
                    ? 'bg-[#0F5132] border-[#34D399] text-[#ECFDF5]'
                    : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
                }`}
              >
                A {pts} puntos
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[100, 200].map((ante) => (
              <button
                key={ante}
                type="button"
                onClick={() => onConfigure(state.mode, state.targetPoints, ante)}
                className={`min-h-[40px] rounded font-mono-tabular text-xs font-bold border-2 cursor-pointer ${
                  state.entryAnte === ante
                    ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                    : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
                }`}
              >
                Entrada ${ante}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={state.seats.length >= requiredSeats}
            onClick={onAddBot}
            className="min-h-[44px] rounded-lg text-xs font-bold bg-[#1E293B] border border-[#64748B] text-[#E2E8F0] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Bot ({state.seats.length}/{requiredSeats})</span>
          </button>
          <button
            type="button"
            disabled={botCount === 0}
            onClick={onRemoveBots}
            className="min-h-[44px] rounded-lg text-xs font-bold bg-[#381421] border border-[#8C6218] text-[#FDE68A] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Quitar Bots</span>
          </button>
        </div>

        <button
          type="button"
          disabled={state.seats.length < requiredSeats || playerBalance < state.entryAnte}
          onClick={onStartMatch}
          className="w-full min-h-[52px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-45"
        >
          COMENZAR PARTIDO (${state.entryAnte})
        </button>

        <button
          type="button"
          disabled={!canExit}
          onClick={onExit}
          className="w-full min-h-[44px] rounded-lg text-xs font-bold snes-button-velvet cursor-pointer"
        >
          Volver al Lobby (B)
        </button>
      </div>
    );
  }

  const canCallEnvido =
    isMyTurn && state.currentRound === 0 && !state.envidoResolved && state.trucoLevel === 1;
  const canCallTruco = isMyTurn && state.trucoLevel === 1;
  const canCallRetruco =
    isMyTurn && state.trucoLevel === 2 && state.trucoOwnerTeam === mySeat?.team;
  const canCallValeCuatro =
    isMyTurn && state.trucoLevel === 3 && state.trucoOwnerTeam === mySeat?.team;

  const pending = state.pendingCall;
  const envidoChain = pending?.envidoChain ?? [];
  const lastEnvido = envidoChain[envidoChain.length - 1];

  return (
    <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
      {/* Score & Team Banner */}
      <div className="flex items-center justify-between bg-[#14070B] border border-[#5C222E] rounded-lg px-3 py-2 text-xs">
        <span className="font-bold text-[#FACC15]">
          Equipo {mySeat?.team ?? '?'} · Mano: {state.seats[state.manoSeatIndex]?.playerName ?? '-'}
        </span>
        <span className="font-mono-tabular text-[#E5D3B3]">
          A: <strong className="text-[#38BDF8]">{state.teamAScore}</strong> | B:{' '}
          <strong className="text-[#FB7185]">{state.teamBScore}</strong>
        </span>
      </div>

      {/* Private Spanish Hand (Mobile Controller shows face-up + tapar button; Solo PC hides faces by default & lets user play face-down or via Hold-to-Peek) */}
      <div className="bg-[#062415] border-2 border-[#D4A024] rounded-xl p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[#A7F3D0] font-semibold">
            {isMyTurn ? 'Tu turno — Toca una carta para tirarla' : 'Tus cartas privadas'}
          </span>
          {!hideCardsInPanel && (
            <div className="flex items-center gap-2">
              <span className="font-mono-tabular font-bold text-[#FACC15]">
                Envido: {envidoScore}
              </span>
              <button
                type="button"
                onClick={() => setCovered((v) => !v)}
                className="px-2 py-1 rounded bg-[#14070B] border border-[#8C6218] text-[11px] text-[#FDE68A] flex items-center gap-1 cursor-pointer"
              >
                {covered ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                <span>{covered ? 'Ver' : 'Tapar'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-3 min-h-[108px]">
          {privateCards.length === 0 ? (
            <span className="text-xs text-[#6EE7B7]">Sin cartas en mano</span>
          ) : (
            privateCards.map((card, idx) =>
              hideCardsInPanel ? (
                <button
                  key={`solo-slot-${idx}`}
                  type="button"
                  disabled={!isMyTurn}
                  onClick={() => onPlayCard(idx)}
                  className="flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <SpanishPixelCard faceDown size="md" />
                  <span className="text-[10px] font-mono-tabular text-[#FDE68A]">
                    Jugar #{idx + 1}
                  </span>
                </button>
              ) : (
                <SpanishPixelCard
                  key={`priv-truco-${idx}`}
                  card={card}
                  faceDown={covered}
                  size="md"
                  highlight={isMyTurn}
                  disabled={!isMyTurn}
                  onClick={() => onPlayCard(idx)}
                />
              )
            )
          )}
        </div>
      </div>

      {/* Pending Call Response (Quiero / No Quiero / Counter-Raise) */}
      {mustRespond && pending && (
        <div className="bg-[#381421] border-2 border-[#FACC15] rounded-xl p-3 flex flex-col gap-2.5">
          <p className="font-pixel text-[11px] text-center text-[#FEF08A]">
            ¡TE CANTARON{' '}
            {pending.kind === 'envido'
              ? formatTrucoCallLabel(lastEnvido ?? 'envido')
              : pending.trucoTargetLevel === 4
                ? 'VALE CUATRO'
                : pending.trucoTargetLevel === 3
                  ? 'RETRUCO'
                  : 'TRUCO'}
            !
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onRespondCall(true)}
              className="min-h-[48px] rounded-xl font-pixel text-xs snes-button-emerald cursor-pointer"
            >
              QUIERO
            </button>
            <button
              type="button"
              onClick={() => onRespondCall(false)}
              className="min-h-[48px] rounded-xl font-pixel text-xs snes-button-velvet cursor-pointer"
            >
              NO QUIERO
            </button>
          </div>

          {pending.kind === 'envido' && (
            <div className="grid grid-cols-2 gap-2">
              {lastEnvido === 'envido' && envidoChain.length < 2 && (
                <button
                  type="button"
                  onClick={() => onCallEnvido('envido')}
                  className="min-h-[40px] rounded-lg text-xs font-bold snes-button-gold cursor-pointer"
                >
                  Envido Envido
                </button>
              )}
              {lastEnvido !== 'real_envido' && lastEnvido !== 'falta_envido' && (
                <button
                  type="button"
                  onClick={() => onCallEnvido('real_envido')}
                  className="min-h-[40px] rounded-lg text-xs font-bold snes-button-gold cursor-pointer"
                >
                  Real Envido
                </button>
              )}
              {lastEnvido !== 'falta_envido' && (
                <button
                  type="button"
                  onClick={() => onCallEnvido('falta_envido')}
                  className="min-h-[40px] rounded-lg text-xs font-bold snes-button-gold cursor-pointer"
                >
                  Falta Envido
                </button>
              )}
            </div>
          )}

          {pending.kind === 'truco' && pending.trucoTargetLevel === 2 && (
            <button
              type="button"
              onClick={() => onCallTruco('retruco')}
              className="min-h-[42px] rounded-lg font-pixel text-[11px] snes-button-gold cursor-pointer"
            >
              ¡QUIERO RETRUCO!
            </button>
          )}
          {pending.kind === 'truco' && pending.trucoTargetLevel === 3 && (
            <button
              type="button"
              onClick={() => onCallTruco('vale_cuatro')}
              className="min-h-[42px] rounded-lg font-pixel text-[11px] snes-button-gold cursor-pointer"
            >
              ¡QUIERO VALE CUATRO!
            </button>
          )}
        </div>
      )}

      {/* Contextual Calls on Player's Turn */}
      {isMyTurn && (
        <div className="flex flex-col gap-2">
          {canCallEnvido && (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onCallEnvido('envido')}
                className="min-h-[44px] rounded-lg text-xs font-bold snes-button-emerald cursor-pointer"
              >
                Envido
              </button>
              <button
                type="button"
                onClick={() => onCallEnvido('real_envido')}
                className="min-h-[44px] rounded-lg text-xs font-bold snes-button-emerald cursor-pointer"
              >
                Real Envido
              </button>
              <button
                type="button"
                onClick={() => onCallEnvido('falta_envido')}
                className="min-h-[44px] rounded-lg text-xs font-bold snes-button-emerald cursor-pointer"
              >
                Falta Envido
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {canCallTruco && (
              <button
                type="button"
                onClick={() => onCallTruco('truco')}
                className="min-h-[48px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer"
              >
                ¡TRUCO!
              </button>
            )}
            {canCallRetruco && (
              <button
                type="button"
                onClick={() => onCallTruco('retruco')}
                className="min-h-[48px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer"
              >
                ¡RETRUCO!
              </button>
            )}
            {canCallValeCuatro && (
              <button
                type="button"
                onClick={() => onCallTruco('vale_cuatro')}
                className="min-h-[48px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer"
              >
                ¡VALE CUATRO!
              </button>
            )}

            <button
              type="button"
              onClick={onFold}
              className={`min-h-[48px] rounded-xl font-pixel text-[11px] snes-button-velvet cursor-pointer ${
                !canCallTruco && !canCallRetruco && !canCallValeCuatro ? 'col-span-2' : ''
              }`}
            >
              IRSE AL MAZO
            </button>
          </div>
        </div>
      )}

      {!isMyTurn && !mustRespond && (
        <div className="bg-[#14070B] border border-[#5C222E] rounded-lg p-3 text-center text-xs text-[#E5D3B3]">
          {state.statusMessage}
        </div>
      )}

      <button
        type="button"
        onClick={onExit}
        className="w-full min-h-[44px] rounded-lg text-xs font-bold snes-button-velvet cursor-pointer"
      >
        Volver al Lobby (B)
      </button>
    </div>
  );
}
