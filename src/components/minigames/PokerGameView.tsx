import { useEffect, useState } from 'react';
import { Bot, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { PlayingCard, PokerGameState } from '../../types/minigames';
import { SpritePreview } from '../SpritePreview';
import { PixelCard } from './PixelCard';

interface PokerHostViewProps {
  state: PokerGameState;
  isSolo?: boolean;
  soloCards?: PlayingCard[];
}

function phaseLabel(phase: PokerGameState['phase']): string {
  switch (phase) {
    case 'waiting':
      return 'MESA ABIERTA';
    case 'preflop':
      return 'PRE-FLOP';
    case 'flop':
      return 'FLOP';
    case 'turn':
      return 'TURN';
    case 'river':
      return 'RIVER';
    case 'showdown':
      return 'SHOWDOWN';
  }
}

export function PokerHostView({ state, isSolo = false, soloCards = [] }: PokerHostViewProps) {
  const [now, setNow] = useState(() => performance.now());
  const [peekSolo, setPeekSolo] = useState(false);

  useEffect(() => {
    if (!state.turnEndsAt && !state.nextHandAt) return;
    const id = window.setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, [state.turnEndsAt, state.nextHandAt]);

  const turnSecondsLeft = state.turnEndsAt
    ? Math.max(0, Math.ceil((state.turnEndsAt - now) / 1000))
    : null;
  const turnPct = state.turnEndsAt
    ? Math.max(0, Math.min(100, ((state.turnEndsAt - now) / 20000) * 100))
    : 0;

  return (
    <div className="relative vga-table vga-notch-xl p-5 sm:p-7 flex flex-col gap-4">
      {/* Table Top Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-b border-[#166534] pb-2">
        <div className="flex items-center gap-2.5">
          <span className="font-pixel text-[#FACC15]">TEXAS HOLD’EM</span>
          <span className="px-2 py-0.5 rounded bg-[#062415] border border-[#166534] font-mono-tabular text-[11px] text-[#A7F3D0]">
            Ciegas ${state.smallBlind}/${state.bigBlind}
          </span>
          <span className="px-2 py-0.5 rounded bg-[#14070B] border border-[#D4A024] font-pixel text-[10px] text-[#FDE68A]">
            {phaseLabel(state.phase)}
          </span>
        </div>

        <div className="flex items-center gap-3">
          {turnSecondsLeft !== null && (
            <span
              className={`px-2 py-0.5 rounded font-mono-tabular font-bold border ${
                turnSecondsLeft <= 5
                  ? 'bg-[#4C0519] border-[#FB7185] text-[#FFE4E6]'
                  : 'bg-[#14070B] border-[#FACC15] text-[#FACC15]'
              }`}
            >
              Turno: {turnSecondsLeft}s
            </span>
          )}
          <span className="text-[#ECFDF5] font-medium">{state.statusMessage}</span>
        </div>
      </div>

      {/* Central Oval Felt: Pot & 5 Community Cards */}
      <div className="bg-[#0B462B] border-2 border-[#D4A024]/60 rounded-[36px] py-4 px-4 flex flex-col items-center gap-3 shadow-[inset_0_0_24px_rgba(0,0,0,0.4)]">
        <div className="flex items-center gap-3">
          <div className="px-4 py-1.5 rounded-lg bg-[#14070B] border-2 border-[#FACC15] flex items-center gap-2">
            <span className="text-[11px] text-[#E5D3B3]">POZO</span>
            <span className="font-mono-tabular text-base font-bold text-[#FACC15]">
              ${state.pot.toLocaleString()}
            </span>
          </div>
          {state.currentBet > 0 && state.phase !== 'waiting' && state.phase !== 'showdown' && (
            <div className="px-3 py-1.5 rounded-lg bg-[#062415] border border-[#34D399]/60 text-xs font-mono-tabular text-[#A7F3D0]">
              Apuesta actual: <strong className="text-[#FAF3E0]">${state.currentBet}</strong>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 min-h-[74px]">
          {[0, 1, 2, 3, 4].map((idx) => {
            const card = state.communityCards[idx];
            return card ? (
              <PixelCard key={`comm-${idx}`} card={card} size="sm" />
            ) : (
              <div
                key={`slot-${idx}`}
                className="w-11 h-16 rounded-md border border-dashed border-[#34D399]/40 bg-[#062415]/40 flex items-center justify-center text-[10px] text-[#6EE7B7]/60"
              >
                {idx < 3 ? 'FLOP' : idx === 3 ? 'TURN' : 'RIV'}
              </div>
            );
          })}
        </div>
      </div>

      {/* Up to 6 Seats Around the Table */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
        {Array.from({ length: 6 }).map((_, slotIdx) => {
          const seat = state.seats[slotIdx];
          if (!seat) {
            return (
              <div
                key={`pk-empty-${slotIdx}`}
                className="rounded-xl border border-dashed border-[#166534] bg-[#062415]/35 p-3 min-h-[116px] flex items-center justify-center text-[11px] text-[#6EE7B7]/70"
              >
                Asiento {slotIdx + 1} libre
              </div>
            );
          }

          const isDealer = state.seats.length >= 2 && state.dealerIndex === slotIdx;
          const isTurn =
            state.phase !== 'waiting' &&
            state.phase !== 'showdown' &&
            state.activeTurnIndex === slotIdx;
          const showRevealed = state.phase === 'showdown' && seat.revealedCards.length > 0;

          return (
            <div
              key={seat.playerId}
              className={`relative rounded-xl border-2 p-2.5 flex flex-col justify-between gap-2 min-h-[116px] transition-colors ${
                seat.isWinner
                  ? 'bg-[#14532D] border-[#FACC15] shadow-[0_0_0_2px_rgba(250,204,21,0.35)]'
                  : isTurn
                    ? 'bg-[#0F5132] border-[#FACC15]'
                    : seat.folded
                      ? 'bg-[#14070B]/60 border-[#4A1C2A] opacity-60'
                      : 'bg-[#062415] border-[#166534]'
              }`}
            >
              {/* Player Header + Dealer Badge */}
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <SpritePreview colorId={seat.colorId} scale={1.1} />
                  <span className="text-xs font-bold text-[#FAF3E0] truncate">
                    {seat.playerName}
                  </span>
                  {seat.isBot && (
                    <span className="px-1 py-0.2 bg-[#1E293B] border border-[#64748B] rounded text-[9px] text-[#CBD5E1] shrink-0">
                      BOT
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {isDealer && (
                    <span
                      title="Dealer"
                      className="w-5 h-5 rounded-full bg-[#FACC15] border border-[#78350F] text-[#14070B] font-mono-tabular text-[10px] font-extrabold flex items-center justify-center"
                    >
                      D
                    </span>
                  )}
                  {seat.isBot && (
                    <span className="font-mono-tabular text-[10px] text-[#A7F3D0]">
                      ${seat.botChips}
                    </span>
                  )}
                </div>
              </div>

              {/* Hole Cards (ALWAYS hidden on TV until Showdown!) */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {!seat.hasCards ? (
                    <span className="text-[10px] text-[#6EE7B7]">Sin repartir</span>
                  ) : showRevealed ? (
                    seat.revealedCards.map((c, ci) => (
                      <PixelCard key={`${seat.playerId}-rev-${ci}`} card={c} size="sm" />
                    ))
                  ) : (
                    <>
                      <PixelCard faceDown size="sm" />
                      <PixelCard faceDown size="sm" />
                    </>
                  )}
                </div>

                <div className="text-right flex flex-col items-end gap-0.5">
                  {seat.lastAction && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                        seat.lastAction === 'Fold'
                          ? 'bg-[#4C0519] border-[#9F1239] text-[#FDA4AF]'
                          : 'bg-[#14070B] border-[#8C6218] text-[#FDE68A]'
                      }`}
                    >
                      {seat.lastAction}
                    </span>
                  )}
                  {seat.roundBet > 0 && (
                    <span className="font-mono-tabular text-[11px] font-bold text-[#34D399]">
                      Mesa: ${seat.roundBet}
                    </span>
                  )}
                </div>
              </div>

              {/* Showdown Hand Label or 20s Turn Countdown */}
              {seat.handLabel ? (
                <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#166534]/60">
                  <span className="text-[#ECFDF5] font-semibold">{seat.handLabel}</span>
                  {seat.wonAmount > 0 && (
                    <span className="font-mono-tabular font-bold text-[#FACC15]">
                      +${seat.wonAmount.toLocaleString()}
                    </span>
                  )}
                </div>
              ) : isTurn && turnSecondsLeft !== null ? (
                <div className="w-full h-1.5 bg-[#14070B] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FACC15] transition-all duration-200"
                    style={{ width: `${turnPct}%` }}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {/* 1-Player PC Hold-To-Peek Corner Overlay */}
      {isSolo && soloCards.length > 0 && state.phase !== 'waiting' && (
        <div className="flex items-end justify-end gap-3 pt-1">
          {peekSolo && (
            <div className="bg-[#14070B] border-2 border-[#FACC15] rounded-xl p-2.5 flex items-center gap-2 shadow-xl">
              {soloCards.map((c, i) => (
                <PixelCard key={`solo-peek-${i}`} card={c} size="sm" />
              ))}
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

interface PokerControllerViewProps {
  state: PokerGameState;
  playerId: string;
  playerBalance: number;
  privateCards: PlayingCard[];
  hideCardsInPanel?: boolean;
  onSetBlinds: (smallBlind: number) => void;
  onAddBot: () => void;
  onRemoveBots: () => void;
  onStartHand: () => void;
  onCheckCall: () => void;
  onRaise: (amount: number) => void;
  onAllIn: () => void;
  onFold: () => void;
  onExit: () => void;
}

export function PokerControllerView({
  state,
  playerId,
  playerBalance,
  privateCards,
  hideCardsInPanel = false,
  onSetBlinds,
  onAddBot,
  onRemoveBots,
  onStartHand,
  onCheckCall,
  onRaise,
  onAllIn,
  onFold,
  onExit,
}: PokerControllerViewProps) {
  const [covered, setCovered] = useState(false);

  const mySeatIdx = state.seats.findIndex((s) => s.playerId === playerId);
  const mySeat = mySeatIdx >= 0 ? state.seats[mySeatIdx] : undefined;
  const isMyTurn =
    state.phase !== 'waiting' &&
    state.phase !== 'showdown' &&
    state.activeTurnIndex === mySeatIdx &&
    !mySeat?.folded &&
    !mySeat?.allIn;

  const canExit =
    !mySeat ||
    state.phase === 'waiting' ||
    state.phase === 'showdown' ||
    mySeat.folded ||
    mySeat.totalContribution === 0;

  if (state.phase === 'waiting') {
    const botCount = state.seats.filter((s) => s.isBot).length;
    const blindOptions = [10, 25, 50];

    return (
      <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
        <div className="bg-[#062415] border border-[#166534] rounded-lg p-3 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#A7F3D0]">
            <span>Ciegas de la mesa</span>
            <span className="font-mono-tabular font-bold text-[#FACC15]">
              ${state.smallBlind} / ${state.bigBlind}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {blindOptions.map((sb) => (
              <button
                key={sb}
                type="button"
                onClick={() => onSetBlinds(sb)}
                className={`min-h-[40px] rounded font-mono-tabular text-xs font-bold border-2 cursor-pointer ${
                  state.smallBlind === sb
                    ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                    : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
                }`}
              >
                ${sb}/${sb * 2}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={botCount >= 3 || state.seats.length >= 6}
            onClick={onAddBot}
            className="min-h-[44px] rounded-lg text-xs font-bold bg-[#1E293B] border border-[#64748B] text-[#E2E8F0] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Bot ({botCount}/3)</span>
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
          disabled={state.seats.length < 2}
          onClick={onStartHand}
          className="w-full min-h-[52px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-45"
        >
          REPARTIR MANO ({state.seats.length} jug.)
        </button>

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

  const toCall = Math.max(0, state.currentBet - (mySeat?.roundBet ?? 0));
  const raiseDoubleTarget = Math.max(state.currentBet + state.minRaise, state.currentBet * 2 || state.bigBlind * 2);
  const raisePlus50Target = Math.max(state.currentBet + state.minRaise, state.currentBet + 50);

  return (
    <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
      {/* Private Cards Area (on Mobile phone; hidden in Solo PC because of bottom-corner peek button) */}
      {!hideCardsInPanel && (
        <div className="bg-[#062415] border-2 border-[#D4A024] rounded-xl p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {privateCards.length === 0 ? (
              <span className="text-xs text-[#A7F3D0]">Esperando cartas privadas…</span>
            ) : covered ? (
              <>
                <PixelCard faceDown size="md" />
                <PixelCard faceDown size="md" />
              </>
            ) : (
              privateCards.map((c, i) => <PixelCard key={`priv-pk-${i}`} card={c} size="md" />)
            )}
          </div>

          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => setCovered((v) => !v)}
              className="px-3 py-2 rounded-lg text-xs font-bold bg-[#14070B] border border-[#8C6218] text-[#FDE68A] flex items-center gap-1.5 cursor-pointer"
            >
              {covered ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>{covered ? 'Destapar' : 'Tapar'}</span>
            </button>
            <span className="font-mono-tabular text-xs text-[#34D399]">
              Saldo: ${playerBalance.toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* Turn Controls */}
      {isMyTurn ? (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onCheckCall}
              className="min-h-[52px] rounded-xl font-pixel text-[11px] snes-button-emerald cursor-pointer"
            >
              {toCall === 0 ? 'PASAR (CHECK)' : `IGUALAR $${Math.min(playerBalance, toCall)}`}
            </button>
            <button
              type="button"
              onClick={onFold}
              className="min-h-[52px] rounded-xl font-pixel text-[11px] snes-button-velvet cursor-pointer"
            >
              RETIRARSE
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={playerBalance <= toCall}
              onClick={() => onRaise(raiseDoubleTarget)}
              className="min-h-[46px] rounded-lg font-mono-tabular text-xs font-bold snes-button-gold cursor-pointer disabled:opacity-40"
            >
              Subir x2 (${raiseDoubleTarget})
            </button>
            <button
              type="button"
              disabled={playerBalance <= toCall}
              onClick={() => onRaise(raisePlus50Target)}
              className="min-h-[46px] rounded-lg font-mono-tabular text-xs font-bold snes-button-gold cursor-pointer disabled:opacity-40"
            >
              +$50 (${raisePlus50Target})
            </button>
            <button
              type="button"
              disabled={playerBalance <= 0}
              onClick={onAllIn}
              className="min-h-[46px] rounded-lg font-pixel text-[10px] bg-[#991B1B] border-2 border-[#FACC15] text-[#FEF08A] cursor-pointer disabled:opacity-40"
            >
              ALL-IN
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#14070B] border border-[#5C222E] rounded-lg p-3 text-center text-xs text-[#E5D3B3]">
          <div className="flex items-center justify-center gap-1.5">
            {state.seats[state.activeTurnIndex]?.isBot && <Bot className="w-3.5 h-3.5 text-[#FACC15]" />}
            <span>{state.statusMessage}</span>
          </div>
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
