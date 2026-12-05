import { useEffect, useState } from 'react';
import { HorseRacingGameState, RACING_HORSES } from '../../types/minigames';
import { PixelSprite } from '../PixelSprite';

const HORSE_FRAME_A = [
  '..........kk......',
  '.........kJJk.....',
  '.........kjjk.kk..',
  '..kkkkkkkkBBBBBkk.',
  '.kBBBBBBBBBBBBBBBk',
  'kmBBBBBBBBBBBBBBbk',
  'kmBBBBBBBBBBBBBbbk',
  '.kkBBBBBBBBBBBkkk.',
  '...kBBkkkkkkBBk...',
  '..kBBk......kBBk..',
  '.kBBk........kBBk.',
  '.kkk..........kkk.',
];
const HORSE_FRAME_B = [
  '..........kk......',
  '.........kJJk.....',
  '.........kjjk.kk..',
  '..kkkkkkkkBBBBBkk.',
  '.kBBBBBBBBBBBBBBBk',
  'kmBBBBBBBBBBBBBBbk',
  'kmBBBBBBBBBBBBBbbk',
  '.kkBBBBBBBBBBBkkk.',
  '...kBBk....kBBk...',
  '....kBBk..kBBk....',
  '.....kBBkkBBk.....',
  '......kkk.kkk.....',
];

function PixelHorseIcon({
  colorHex,
  jockeyHex,
  galloping,
}: {
  colorHex: string;
  jockeyHex: string;
  galloping: boolean;
}) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!galloping) return;
    const id = window.setInterval(() => setFrame((f) => (f + 1) % 2), 140);
    return () => clearInterval(id);
  }, [galloping]);
  return (
    <PixelSprite
      rows={frame === 0 ? HORSE_FRAME_A : HORSE_FRAME_B}
      palette={{ k: '#14070B', B: colorHex, b: '#00000055', m: '#1F2937', J: jockeyHex, j: '#FAF3E0' }}
      className="w-11 h-8"
    />
  );
}

export function HorseRacingHostView({ state }: { state: HorseRacingGameState }) {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (!state.betTimerEndsAt) return;
    const id = window.setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, [state.betTimerEndsAt]);

  const secondsLeft = state.betTimerEndsAt
    ? Math.max(0, Math.ceil((state.betTimerEndsAt - now) / 1000))
    : null;

  return (
    <div className="snes-frame-emerald p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-pixel text-[#FACC15]">HIPÓDROMO PIXEL TURF</span>
        <div className="flex items-center gap-3">
          {secondsLeft !== null && state.phase === 'betting' && (
            <span className="px-2.5 py-0.5 rounded bg-[#14070B] border border-[#FACC15] font-mono-tabular font-bold text-[#FACC15]">
              Largada en: {secondsLeft}s
            </span>
          )}
          <span className="text-[#A7F3D0] font-medium">{state.statusMessage}</span>
        </div>
      </div>

      {/* 5-Lane Turf Track */}
      <div className="relative bg-[#0F5132] border-2 border-[#78350F] rounded-lg p-3 space-y-2 overflow-hidden">
        {/* Checkered Finish Line */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 right-10 w-3 opacity-80"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, #FFFFFF 0px, #FFFFFF 6px, #111827 6px, #111827 12px)',
          }}
        />

        {RACING_HORSES.map((horse, idx) => {
          const pct = state.progress[idx] ?? 0;
          const horseBets = state.bets.filter((b) => b.horseId === horse.id);
          const isWinner = state.phase === 'result' && state.winnerHorseId === horse.id;

          return (
            <div
              key={horse.id}
              className={`relative h-12 rounded border flex items-center px-2 ${
                isWinner
                  ? 'bg-[#14532D] border-[#FACC15]'
                  : 'bg-[#064E3B]/80 border-[#166534]'
              }`}
            >
              {/* Lane Label & Odds */}
              <div className="w-36 shrink-0 flex items-center gap-2 z-10">
                <span
                  className="w-5 h-5 rounded font-mono-tabular text-xs font-bold flex items-center justify-center text-[#14070B]"
                  style={{ backgroundColor: horse.colorHex }}
                >
                  {horse.id}
                </span>
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-[#FAF3E0] truncate">
                    {horse.name}
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[#FACC15]">
                    Cuota x{horse.odds}
                  </div>
                </div>
              </div>

              {/* Track Strip */}
              <div className="relative flex-1 h-full flex items-center">
                <div
                  style={{
                    left: `${Math.min(92, pct * 0.92)}%`,
                  }}
                  className="absolute transition-[left] duration-75 ease-linear flex items-center gap-1"
                >
                  <PixelHorseIcon
                    colorHex={horse.colorHex}
                    jockeyHex={horse.jockeyHex}
                    galloping={state.phase === 'racing'}
                  />
                </div>
              </div>

              {/* Bettors on this horse */}
              {horseBets.length > 0 && (
                <div className="hidden sm:flex items-center gap-1 z-10 pl-2">
                  {horseBets.map((hb) => (
                    <span
                      key={hb.playerId}
                      className="px-1.5 py-0.5 rounded bg-[#14070B]/90 border border-[#D4A024] text-[10px] font-mono-tabular text-[#FAF3E0]"
                    >
                      {hb.playerName.slice(0, 6)} ${hb.amount}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface HorseRacingControllerViewProps {
  state: HorseRacingGameState;
  playerId: string;
  playerBalance: number;
  onPlaceBet: (horseId: number, amount: number) => void;
  onExit: () => void;
}

export function HorseRacingControllerView({
  state,
  playerId,
  playerBalance,
  onPlaceBet,
  onExit,
}: HorseRacingControllerViewProps) {
  const [selectedHorse, setSelectedHorse] = useState<number>(1);
  const [bet, setBet] = useState<number>(50);

  const myBet = state.bets.find((b) => b.playerId === playerId);
  const canExit = !myBet && state.phase !== 'racing';

  if (state.phase === 'racing') {
    const picked = myBet ? RACING_HORSES.find((h) => h.id === myBet.horseId) : null;
    return (
      <div className="bg-[#062415] border border-[#D4A024] rounded-xl p-4 text-center space-y-2 max-w-md mx-auto w-full">
        <p className="font-pixel text-xs text-[#FACC15]">¡CARRERA EN VIVO!</p>
        {picked ? (
          <p className="text-xs text-[#ECFDF5]">
            Alentando a <strong style={{ color: picked.colorHex }}>{picked.name}</strong> (${myBet?.amount} · x{picked.odds})
          </p>
        ) : (
          <p className="text-xs text-[#A7F3D0]">Observando la carrera en la pantalla principal.</p>
        )}
        <button
          type="button"
          onClick={onExit}
          className="w-full min-h-[44px] rounded-lg text-xs font-bold snes-button-velvet cursor-pointer mt-2"
        >
          Volver al Lobby (B)
        </button>
      </div>
    );
  }

  if (state.phase === 'result') {
    const winner = RACING_HORSES.find((h) => h.id === state.winnerHorseId);
    const won = myBet && winner && myBet.horseId === winner.id;
    return (
      <div className="flex flex-col gap-3 max-w-md mx-auto w-full">
        <div className="bg-[#062415] border border-[#D4A024] rounded-xl p-4 text-center space-y-1">
          <p className="font-pixel text-xs text-[#FACC15]">
            Ganó #{winner?.id} {winner?.name} (x{winner?.odds})
          </p>
          {myBet && (
            <p className={`text-xs font-bold ${won ? 'text-[#34D399]' : 'text-[#FDA4AF]'}`}>
              {won
                ? `¡Acertaste! Premio bruto: $${(myBet.amount * (winner?.odds ?? 1)).toLocaleString()}`
                : 'No acertaste esta carrera.'}
            </p>
          )}
        </div>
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
    <div className="flex flex-col gap-2.5 w-full max-w-lg mx-auto">
      {myBet ? (
        <div className="bg-[#062415] border border-[#166534] rounded-lg p-3 text-center text-xs text-[#A7F3D0]">
          Apostaste <strong className="text-[#FACC15]">${myBet.amount}</strong> al Caballo #{myBet.horseId}. Esperando largada…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-1.5">
            {RACING_HORSES.map((h) => {
              const active = selectedHorse === h.id;
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setSelectedHorse(h.id)}
                  className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border-2 flex sm:flex-col items-center justify-between gap-1 cursor-pointer ${
                    active
                      ? 'bg-[#381421] border-[#FACC15]'
                      : 'bg-[#14070B] border-[#4A1C2A]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: h.colorHex }}
                    />
                    <span className="text-xs font-semibold text-[#FAF3E0] truncate">
                      {h.name}
                    </span>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[#FACC15]">
                    x{h.odds}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="grid grid-cols-4 gap-1.5 flex-1">
              {[25, 50, 100, 250].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBet(amt)}
                  className={`min-h-[40px] rounded font-mono-tabular text-xs font-bold border cursor-pointer ${
                    bet === amt
                      ? 'bg-[#78350F] border-[#FACC15] text-[#FEF08A]'
                      : 'bg-[#14070B] border-[#4A1C2A] text-[#E5D3B3]'
                  }`}
                >
                  ${amt}
                </button>
              ))}
            </div>
            <span className="font-mono-tabular text-xs text-[#34D399] shrink-0">
              ${playerBalance.toLocaleString()}
            </span>
          </div>

          <button
            type="button"
            disabled={playerBalance < bet}
            onClick={() => onPlaceBet(selectedHorse, bet)}
            className="w-full min-h-[48px] rounded-xl font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-40"
          >
            APOSTAR Y LISTO (${bet})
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
