import { useState } from 'react';
import { HILO_MULTIPLIERS, HiLoGameState } from '../../types/minigames';
import { PixelCard } from './PixelCard';

export function HiLoHostView({ state }: { state: HiLoGameState }) {
  const currentPot = Math.round(state.betAmount * state.multiplier);

  return (
    <div className="snes-frame-emerald p-5 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-pixel text-[#FACC15]">CARTA MAYOR O MENOR</span>
        <div className="flex items-center gap-3 font-mono-tabular">
          <span className="text-[#A7F3D0]">
            Jugador: <strong className="text-[#FAF3E0]">{state.activePlayerName ?? '—'}</strong>
          </span>
          <span className="px-2 py-0.5 rounded bg-[#062415] border border-[#D4A024] text-[#FACC15] font-bold">
            Racha: {state.streak} · x{state.multiplier}
          </span>
        </div>
      </div>

      {/* Multiplier Ladder */}
      <div className="grid grid-cols-6 gap-1.5">
        {HILO_MULTIPLIERS.slice(1).map((mult, idx) => {
          const step = idx + 1;
          const active = state.streak === step;
          const passed = state.streak > step;
          return (
            <div
              key={mult}
              className={`rounded py-1.5 text-center font-mono-tabular text-xs font-bold border ${
                active
                  ? 'bg-[#FACC15] border-white text-[#14070B]'
                  : passed
                    ? 'bg-[#15803D] border-[#34D399] text-white'
                    : 'bg-[#062415] border-[#166534] text-[#6EE7B7]'
              }`}
            >
              x{mult}
            </div>
          );
        })}
      </div>

      {/* Felt Card Table Area */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-3">
        {/* Draw Deck */}
        <div className="flex flex-col items-center gap-1.5">
          <PixelCard faceDown size="md" />
          <span className="text-[11px] text-[#A7F3D0]">Mazo (As=1 a K=13)</span>
        </div>

        {/* Active Card */}
        <div className="flex flex-col items-center gap-2">
          {state.currentCard ? (
            <PixelCard card={state.currentCard} size="lg" />
          ) : (
            <div className="w-24 h-36 sm:w-28 sm:h-40 rounded-md border-2 border-dashed border-[#34D399]/50 flex items-center justify-center text-xs text-[#6EE7B7] text-center px-2">
              Apuesta para repartir
            </div>
          )}
          {state.phase === 'playing' && (
            <span className="font-mono-tabular text-xs font-bold text-[#FEF08A]">
              Pozo actual: ${currentPot.toLocaleString()}
            </span>
          )}
        </div>

        {/* Previous Cards Trail */}
        {state.previousCards.length > 0 && (
          <div className="flex flex-col items-center gap-1.5">
            <div className="flex items-center -space-x-4">
              {state.previousCards.slice(-4).map((c, i) => (
                <PixelCard key={`${c.rank}-${c.suit}-${i}`} card={c} size="sm" />
              ))}
            </div>
            <span className="text-[11px] text-[#A7F3D0]">Anteriores</span>
          </div>
        )}
      </div>

      <div
        className={`rounded-lg px-4 py-2.5 text-center text-xs sm:text-sm font-semibold border ${
          state.lastOutcome === 'hit' || state.lastOutcome === 'cashed'
            ? 'bg-[#064E3B] border-[#FACC15] text-[#FEF08A]'
            : state.lastOutcome === 'miss'
              ? 'bg-[#4C0519] border-[#FB7185] text-[#FFE4E6]'
              : 'bg-[#062415] border-[#166534] text-[#ECFDF5]'
        }`}
      >
        {state.lastMessage}
      </div>
    </div>
  );
}

interface HiLoControllerViewProps {
  state: HiLoGameState;
  playerId: string;
  playerBalance: number;
  handheldMode?: boolean;
  onStart: (betAmount: number) => void;
  onGuess: (choice: 'higher' | 'lower') => void;
  onCashout: () => void;
  onExit: () => void;
}

export function HiLoControllerView({
  state,
  playerId,
  playerBalance,
  handheldMode = false,
  onStart,
  onGuess,
  onCashout,
  onExit,
}: HiLoControllerViewProps) {
  const [bet, setBet] = useState(50);
  const isPlayingMine = state.phase === 'playing' && state.activePlayerId === playerId;
  const isBusyOther = state.phase === 'playing' && state.activePlayerId !== playerId;
  const currentPot = Math.round(state.betAmount * state.multiplier);

  const handheldDisplay = handheldMode && (
    <div className="bg-[#0B3B24] border-2 border-[#D4A024] rounded-xl p-3 flex flex-col gap-2.5">
      <div className="grid grid-cols-6 gap-1">
        {HILO_MULTIPLIERS.slice(1).map((mult, idx) => {
          const step = idx + 1;
          const active = state.streak === step;
          const passed = state.streak > step;
          return (
            <div
              key={mult}
              className={`rounded py-1 text-center font-mono-tabular text-[11px] font-bold border ${
                active
                  ? 'bg-[#FACC15] border-white text-[#14070B]'
                  : passed
                    ? 'bg-[#15803D] border-[#34D399] text-white'
                    : 'bg-[#062415] border-[#166534] text-[#6EE7B7]'
              }`}
            >
              x{mult}
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-center gap-4 py-1">
        <PixelCard faceDown size="sm" />
        {state.currentCard ? (
          <PixelCard card={state.currentCard} size="md" />
        ) : (
          <div className="w-16 h-24 rounded-md border-2 border-dashed border-[#34D399]/50 flex items-center justify-center text-[10px] text-[#6EE7B7] text-center px-1">
            As=1 a K=13
          </div>
        )}
        {state.previousCards.length > 0 && (
          <div className="flex flex-col items-center gap-1">
            <div className="flex items-center -space-x-6">
              {state.previousCards.slice(-2).map((c, i) => (
                <PixelCard key={`hh-${c.rank}-${c.suit}-${i}`} card={c} size="sm" />
              ))}
            </div>
            <span className="text-[9px] text-[#A7F3D0]">Previas</span>
          </div>
        )}
      </div>

      <div
        className={`rounded px-2.5 py-1.5 text-center text-xs font-semibold border ${
          state.lastOutcome === 'hit' || state.lastOutcome === 'cashed'
            ? 'bg-[#064E3B] border-[#FACC15] text-[#FEF08A]'
            : state.lastOutcome === 'miss'
              ? 'bg-[#4C0519] border-[#FB7185] text-[#FFE4E6]'
              : 'bg-[#062415] border-[#166534] text-[#ECFDF5]'
        }`}
      >
        {state.lastMessage}
      </div>
    </div>
  );

  if (isBusyOther) {
    return (
      <div className="text-center space-y-3 py-4">
        <p className="text-xs text-[#FDE68A]">
          {state.activePlayerName} está jugando una racha en esta mesa.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="px-5 py-2.5 rounded-lg text-xs font-bold snes-button-velvet cursor-pointer"
        >
          Volver al Lobby (B)
        </button>
      </div>
    );
  }

  if (!isPlayingMine) {
    const bets = [25, 50, 100, 250];
    return (
      <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
        {handheldDisplay}
        <div className="flex items-center justify-between text-xs text-[#E5D3B3]">
          <span>Apuesta inicial</span>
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
          onClick={() => onStart(bet)}
          className="w-full min-h-[52px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-45"
        >
          REPARTIR CARTA (${bet})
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

  return (
    <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
      {handheldDisplay}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onGuess('higher')}
          className="min-h-[58px] rounded-xl font-pixel text-xs sm:text-sm snes-button-emerald cursor-pointer"
        >
          MAYOR ▲
        </button>
        <button
          type="button"
          onClick={() => onGuess('lower')}
          className="min-h-[58px] rounded-xl font-pixel text-xs sm:text-sm snes-button-velvet cursor-pointer"
        >
          MENOR ▼
        </button>
      </div>

      <button
        type="button"
        disabled={state.streak <= 0}
        onClick={onCashout}
        className="w-full min-h-[48px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-40"
      >
        {state.streak > 0
          ? `COBRAR $${currentPot.toLocaleString()} (x${state.multiplier})`
          : 'ACIERTA 1 CARTA PARA COBRAR'}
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
