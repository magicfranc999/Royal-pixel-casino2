import { useState } from 'react';
import { SlotSymbol, SlotsGameState } from '../../types/minigames';
import { PixelSprite, SLOT_SPRITES } from '../PixelSprite';

const SYMBOL_ORDER: SlotSymbol[] = ['CHERRY', 'BAR', 'BELL', 'DIAMOND', 'SEVEN'];

function SlotSymbolGraphic({ symbol }: { symbol: SlotSymbol }) {
  const sprite = SLOT_SPRITES[symbol];
  return <PixelSprite rows={sprite.rows} palette={sprite.palette} className="w-10 h-10 sm:w-12 sm:h-12" title={symbol} />;
}

export function SlotsHostView({ state }: { state: SlotsGameState }) {
  return (
    <div className="flex flex-col lg:flex-row items-stretch gap-5">
      {/* 16-bit Slot Cabinet */}
      <div className="flex-1 snes-frame p-5 flex flex-col items-center gap-4">
        <div className="w-full flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-pixel text-[#FACC15]">
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="w-2 h-2 border border-[#0C0306] animate-pulse"
                style={{ backgroundColor: i % 2 ? '#F87171' : '#FACC15', animationDelay: `${i * 160}ms`, animationDuration: '900ms' }}
              />
            ))}
            <span className="ml-1">ROYAL 777 SLOTS</span>
          </span>
          <span className="text-[#E5D3B3]">
            {state.activePlayerName ? `Jugador: ${state.activePlayerName}` : 'Esperando giro'}
          </span>
        </div>

        {/* 3-Reel Window with Top / Center / Bottom rows */}
        <div className="relative w-full max-w-md vga-inset p-3">
          {/* Center Payline Markers */}
          <div className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 flex items-center justify-between px-0.5 z-10">
            <span className="w-2.5 h-4 bg-[#EF4444] border border-[#FEF08A]" />
            <div className="flex-1 h-0.5 bg-[#EF4444]/40" />
            <span className="w-2.5 h-4 bg-[#EF4444] border border-[#FEF08A]" />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {state.reels.map((centerSym, idx) => {
              const symIdx = SYMBOL_ORDER.indexOf(centerSym);
              const topSym = SYMBOL_ORDER[(symIdx + SYMBOL_ORDER.length - 1) % SYMBOL_ORDER.length];
              const botSym = SYMBOL_ORDER[(symIdx + 1) % SYMBOL_ORDER.length];
              const spinning = state.phase === 'spinning' && !state.reelStopped[idx];

              return (
                <div
                  key={idx}
                  className={`bg-[#FFFBEB] border-2 rounded overflow-hidden flex flex-col items-center ${
                    spinning ? 'border-[#FACC15]' : 'border-[#78350F]'
                  }`}
                >
                  <div className="h-10 w-full flex items-center justify-center opacity-35 scale-75">
                    <SlotSymbolGraphic symbol={topSym} />
                  </div>
                  <div
                    className={`h-20 w-full flex items-center justify-center border-y border-[#E5D3B3] ${
                      spinning ? 'translate-y-0.5 blur-[0.5px]' : ''
                    }`}
                  >
                    <SlotSymbolGraphic symbol={centerSym} />
                  </div>
                  <div className="h-10 w-full flex items-center justify-center opacity-35 scale-75">
                    <SlotSymbolGraphic symbol={botSym} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Outcome Banner */}
        <div
          className={`w-full max-w-md rounded-lg px-4 py-2.5 text-center border text-xs sm:text-sm font-semibold ${
            state.phase === 'result' && state.lastPayout > 0
              ? 'bg-[#064E3B] border-[#FACC15] text-[#FEF08A]'
              : 'bg-[#14070B] border-[#5C222E] text-[#FAF3E0]'
          }`}
        >
          {state.lastMessage}
        </div>
      </div>

      {/* Paytable */}
      <div className="lg:w-60 bg-[#14070B] border-2 border-[#8C6218] rounded-xl p-4 flex flex-col justify-between gap-3">
        <h3 className="font-pixel text-xs text-[#FACC15] text-center">TABLA DE PAGOS</h3>
        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between py-1.5 border-b border-[#3D1522]">
            <span className="text-[#FCA5A5] font-bold">7 · 7 · 7</span>
            <span className="font-mono-tabular font-bold text-[#FACC15]">x20</span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[#3D1522]">
            <span className="text-[#7DD3FC] font-semibold">3 Diamantes</span>
            <span className="font-mono-tabular font-bold text-[#FACC15]">x10</span>
          </div>
          <div className="flex items-center justify-between py-1.5 border-b border-[#3D1522]">
            <span className="text-[#FAF3E0]">3 Campanas / BAR / Cereza</span>
            <span className="font-mono-tabular font-bold text-[#FACC15]">x5</span>
          </div>
          <div className="flex items-center justify-between py-1.5">
            <span className="text-[#FDA4AF]">2 Cerezas</span>
            <span className="font-mono-tabular font-bold text-[#34D399]">x2</span>
          </div>
        </div>
        <p className="text-[11px] text-[#C4A882] text-center">
          Línea central activa
        </p>
      </div>
    </div>
  );
}

interface SlotsControllerViewProps {
  state: SlotsGameState;
  playerBalance: number;
  handheldMode?: boolean;
  /** Apuesta controlada desde fuera (p. ej. para que la tecla Espacio use la misma). */
  selectedBet?: number;
  onSelectBet?: (amount: number) => void;
  onSpin: (betAmount: number) => void;
  onExit: () => void;
}

export function SlotsControllerView({
  state,
  playerBalance,
  handheldMode = false,
  selectedBet,
  onSelectBet,
  onSpin,
  onExit,
}: SlotsControllerViewProps) {
  const [localBet, setLocalBet] = useState(50);
  const bet = selectedBet ?? localBet;
  const setBet = (amount: number) => {
    setLocalBet(amount);
    onSelectBet?.(amount);
  };
  const isSpinning = state.phase === 'spinning';
  const bets = [10, 50, 100];

  return (
    <div className="flex flex-col gap-3 w-full max-w-md mx-auto">
      {handheldMode && (
        <div className="bg-[#2A1018] border-2 border-[#D4A024] rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-pixel text-[#FACC15]">ROYAL 777 PORTÁTIL</span>
            <span className="font-mono-tabular text-[#E5D3B3]">
              777 x20 · 💎 x10 · 3x x5 · 2🍒 x2
            </span>
          </div>

          {/* 3 Animated Reels on Phone */}
          <div className="relative bg-[#0F0508] border-2 border-[#8C6218] rounded-lg p-2">
            <div className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 flex items-center justify-between px-0.5 z-10">
              <span className="w-2 h-3 bg-[#EF4444] border border-[#FEF08A]" />
              <div className="flex-1 h-0.5 bg-[#EF4444]/40" />
              <span className="w-2 h-3 bg-[#EF4444] border border-[#FEF08A]" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {state.reels.map((centerSym, idx) => {
                const symIdx = SYMBOL_ORDER.indexOf(centerSym);
                const topSym =
                  SYMBOL_ORDER[(symIdx + SYMBOL_ORDER.length - 1) % SYMBOL_ORDER.length];
                const botSym = SYMBOL_ORDER[(symIdx + 1) % SYMBOL_ORDER.length];
                const spinning = state.phase === 'spinning' && !state.reelStopped[idx];

                return (
                  <div
                    key={idx}
                    className={`bg-[#FFFBEB] border-2 rounded overflow-hidden flex flex-col items-center ${
                      spinning ? 'border-[#FACC15]' : 'border-[#78350F]'
                    }`}
                  >
                    <div className="h-6 w-full flex items-center justify-center opacity-35 scale-[0.55]">
                      <SlotSymbolGraphic symbol={topSym} />
                    </div>
                    <div
                      className={`h-14 w-full flex items-center justify-center border-y border-[#E5D3B3] ${
                        spinning ? 'translate-y-0.5 blur-[0.4px]' : ''
                      }`}
                    >
                      <SlotSymbolGraphic symbol={centerSym} />
                    </div>
                    <div className="h-6 w-full flex items-center justify-center opacity-35 scale-[0.55]">
                      <SlotSymbolGraphic symbol={botSym} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div
            className={`rounded px-2.5 py-1.5 text-center border text-xs font-semibold ${
              state.phase === 'result' && state.lastPayout > 0
                ? 'bg-[#064E3B] border-[#FACC15] text-[#FEF08A]'
                : 'bg-[#14070B] border-[#5C222E] text-[#FAF3E0]'
            }`}
          >
            {state.lastMessage}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[#E5D3B3]">
          <span>Apuesta por giro</span>
          <span className="font-mono-tabular text-[#34D399]">Saldo: ${playerBalance.toLocaleString()}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {bets.map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={isSpinning}
              onClick={() => setBet(amt)}
              className={`min-h-[44px] rounded font-mono-tabular text-sm font-bold border-2 cursor-pointer transition-transform active:scale-95 ${
                bet === amt
                  ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                  : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
              }`}
            >
              ${amt}
            </button>
          ))}
        </div>
      </div>

      {!isSpinning && playerBalance < bet && (
        <p className="text-[11px] text-center text-[#FCA5A5]">
          Saldo insuficiente para apostar ${bet}. Elige una apuesta menor o pide un préstamo en el Cajero.
        </p>
      )}

      <button
        type="button"
        disabled={isSpinning || playerBalance < bet}
        onClick={() => onSpin(bet)}
        className="w-full min-h-[56px] rounded-xl font-pixel text-sm snes-button-gold cursor-pointer disabled:opacity-45"
      >
        {isSpinning ? 'GIRANDO RODILLOS…' : `GIRAR ($${bet}) · A`}
      </button>

      <button
        type="button"
        disabled={isSpinning}
        onClick={onExit}
        className="w-full min-h-[44px] rounded-lg text-xs font-bold snes-button-velvet cursor-pointer disabled:opacity-45"
      >
        Volver al Lobby (B)
      </button>
    </div>
  );
}
