import { useEffect, useState } from 'react';
import { evaluateBlackjackHand } from '../../game/MinigameEngine';
import { BlackjackGameState } from '../../types/minigames';
import { SpritePreview } from '../SpritePreview';
import { PixelCard } from './PixelCard';

export function BlackjackHostView({ state }: { state: BlackjackGameState }) {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (!state.betTimerEndsAt) return;
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(id);
  }, [state.betTimerEndsAt]);

  const dealerEval = evaluateBlackjackHand(state.dealerCards);
  const secondsLeft = state.betTimerEndsAt
    ? Math.max(0, Math.ceil((state.betTimerEndsAt - now) / 1000))
    : null;

  return (
    <div className="vga-table vga-notch-lg p-5 flex flex-col gap-5">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-pixel text-[#FACC15]">BLACKJACK 21 · PAGA 3:2</span>
        <div className="flex items-center gap-3">
          {secondsLeft !== null && (
            <span className="px-2.5 py-0.5 rounded bg-[#14070B] border border-[#FACC15] font-mono-tabular font-bold text-[#FACC15]">
              Cierre apuestas: {secondsLeft}s
            </span>
          )}
          <span className="text-[#A7F3D0] font-medium">{state.statusMessage}</span>
        </div>
      </div>

      {/* Dealer Zone */}
      <div className="flex flex-col items-center gap-2 py-2 border-b border-[#166534]">
        <div className="flex items-center gap-2 text-xs text-[#A7F3D0]">
          <span className="font-semibold">CRUPIER</span>
          {state.dealerCards.length > 0 && (
            <span className="font-mono-tabular font-bold text-[#FACC15]">
              ({state.dealerRevealed ? dealerEval.total : `${dealerEval.total} + ?`})
            </span>
          )}
        </div>

        <div className="flex items-center justify-center gap-2 min-h-[72px]">
          {state.dealerCards.length === 0 ? (
            <span className="text-xs text-[#6EE7B7]">Mesa lista para repartir</span>
          ) : (
            <>
              {state.dealerCards.map((c, idx) => (
                <PixelCard key={`dl-${idx}`} card={c} size="sm" />
              ))}
              {!state.dealerRevealed && state.dealerCards.length === 1 && (
                <PixelCard faceDown size="sm" />
              )}
            </>
          )}
        </div>
      </div>

      {/* Up to 4 Player Seats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((slotIdx) => {
          const seat = state.seats[slotIdx];
          if (!seat) {
            return (
              <div
                key={slotIdx}
                className="rounded-xl border border-dashed border-[#166534] bg-[#062415]/45 p-3 flex flex-col items-center justify-center min-h-[140px] text-[11px] text-[#6EE7B7]"
              >
                Puesto {slotIdx + 1} libre
              </div>
            );
          }

          const isTurn =
            state.phase === 'player_turns' && state.activeSeatIndex === slotIdx;
          const seatEval = evaluateBlackjackHand(seat.cards);

          return (
            <div
              key={seat.playerId}
              className={`rounded-xl border-2 p-3 flex flex-col justify-between gap-2 min-h-[140px] transition-colors ${
                isTurn
                  ? 'bg-[#0F5132] border-[#FACC15] shadow-[0_0_0_2px_rgba(250,204,21,0.3)]'
                  : 'bg-[#062415] border-[#166534]'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <SpritePreview colorId={seat.colorId} scale={1.1} />
                  <span className="text-xs font-bold text-[#FAF3E0] truncate">
                    {seat.playerName}
                  </span>
                </div>
                {seat.bet > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-[#FACC15]">
                    ${seat.bet}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-center -space-x-2 py-1 min-h-[64px]">
                {seat.cards.length === 0 ? (
                  <span className="text-[11px] text-[#A7F3D0]">
                    {seat.bet > 0 ? 'Listo' : 'Eligiendo apuesta…'}
                  </span>
                ) : (
                  seat.cards.map((c, ci) => (
                    <PixelCard key={`${seat.playerId}-c-${ci}`} card={c} size="sm" />
                  ))
                )}
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono-tabular font-bold text-[#ECFDF5]">
                  {seat.cards.length > 0 ? `Pts: ${seatEval.total}` : '—'}
                </span>
                {seat.resultText && (
                  <span
                    className={`font-pixel text-[9px] ${
                      seat.payout > seat.bet
                        ? 'text-[#FACC15]'
                        : seat.payout === seat.bet && seat.bet > 0
                          ? 'text-[#93C5FD]'
                          : 'text-[#FDA4AF]'
                    }`}
                  >
                    {seat.resultText}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface BlackjackControllerViewProps {
  state: BlackjackGameState;
  playerId: string;
  playerBalance: number;
  onBet: (amount: number) => void;
  onHit: () => void;
  onStand: () => void;
  onDouble: () => void;
  onNewHand: () => void;
  onExit: () => void;
}

export function BlackjackControllerView({
  state,
  playerId,
  playerBalance,
  onBet,
  onHit,
  onStand,
  onDouble,
  onNewHand,
  onExit,
}: BlackjackControllerViewProps) {
  const [bet, setBet] = useState(50);
  const mySeatIdx = state.seats.findIndex((s) => s.playerId === playerId);
  const mySeat = mySeatIdx >= 0 ? state.seats[mySeatIdx] : undefined;
  const isMyTurn =
    state.phase === 'player_turns' && state.activeSeatIndex === mySeatIdx && mySeat?.status === 'playing';
  const canExit =
    !mySeat ||
    state.phase === 'payout' ||
    (state.phase === 'betting' && mySeat.bet === 0);

  if (state.phase === 'betting') {
    const bets = [25, 50, 100, 250];
    const alreadyBet = (mySeat?.bet ?? 0) > 0;

    return (
      <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
        {alreadyBet ? (
          <div className="bg-[#062415] border border-[#166534] rounded-lg p-3 text-center text-xs text-[#A7F3D0]">
            Apuesta de <strong className="text-[#FACC15]">${mySeat?.bet}</strong> confirmada. Esperando reparto…
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-xs text-[#E5D3B3]">
              <span>Apuesta Blackjack</span>
              <span className="font-mono-tabular text-[#34D399]">Saldo: ${playerBalance.toLocaleString()}</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {bets.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBet(amt)}
                  className={`min-h-[44px] rounded font-mono-tabular text-xs font-bold border-2 cursor-pointer ${
                    bet === amt
                      ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                      : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
                  }`}
                >
                  ${amt}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={playerBalance < bet}
              onClick={() => onBet(bet)}
              className="w-full min-h-[52px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-45"
            >
              APOSTAR Y REPARTIR (${bet})
            </button>
          </>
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

  if (state.phase === 'payout') {
    return (
      <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
        {mySeat && (
          <div className="bg-[#062415] border border-[#D4A024] rounded-lg p-3 text-center space-y-1">
            <p className="font-pixel text-xs text-[#FACC15]">{mySeat.resultText || 'Mano finalizada'}</p>
            {mySeat.payout > 0 && (
              <p className="text-xs font-mono-tabular text-[#34D399]">
                Cobro total: ${mySeat.payout.toLocaleString()}
              </p>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={onNewHand}
          className="w-full min-h-[48px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer"
        >
          NUEVA MANO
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

  const myEval = mySeat ? evaluateBlackjackHand(mySeat.cards) : null;
  const canDouble =
    isMyTurn && mySeat?.cards.length === 2 && playerBalance >= (mySeat?.bet ?? Infinity);

  return (
    <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
      {mySeat && mySeat.cards.length > 0 && (
        <div className="flex items-center justify-between bg-[#062415] border border-[#166534] rounded-lg px-3 py-2">
          <div className="flex items-center gap-1.5">
            {mySeat.cards.map((c, i) => (
              <PixelCard key={`mc-${i}`} card={c} size="sm" />
            ))}
          </div>
          <div className="text-right">
            <div className="text-[11px] text-[#A7F3D0]">Tu mano</div>
            <div className="font-mono-tabular text-lg font-bold text-[#FACC15]">
              {myEval?.total ?? 0}
            </div>
          </div>
        </div>
      )}

      {isMyTurn ? (
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onHit}
            className="min-h-[54px] rounded-xl font-pixel text-xs snes-button-emerald cursor-pointer"
          >
            PEDIR
          </button>
          <button
            type="button"
            onClick={onStand}
            className="min-h-[54px] rounded-xl font-pixel text-xs snes-button-velvet cursor-pointer"
          >
            PLANTAR
          </button>
          <button
            type="button"
            disabled={!canDouble}
            onClick={onDouble}
            className="min-h-[54px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-40"
          >
            DOBLAR
          </button>
        </div>
      ) : (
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
