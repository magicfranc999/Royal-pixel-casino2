import { useEffect, useRef, useState } from 'react';
import { PixelChip } from '../PixelSprite';
import {
  EUROPEAN_WHEEL_ORDER,
  ROULETTE_RED_NUMBERS,
  RouletteBet,
  RouletteBetKind,
  RouletteGameState,
} from '../../types/minigames';

function getNumberColor(num: number): 'green' | 'red' | 'black' {
  if (num === 0) return 'green';
  return ROULETTE_RED_NUMBERS.has(num) ? 'red' : 'black';
}

function RouletteWheelCanvas({ state }: { state: RouletteGameState }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;

    const draw = (now: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          const cx = w / 2;
          const cy = h / 2;
          const outerR = 84;
          const innerR = 54;
          ctx.clearRect(0, 0, w, h);

          // Wheel rotation & ball position
          let wheelAngle = (now / 3200) % (Math.PI * 2);
          let ballAngle = wheelAngle;
          let ballRadius = 66;

          const sliceAngle = (Math.PI * 2) / EUROPEAN_WHEEL_ORDER.length;

          if (state.phase === 'spinning' && state.winningNumber !== null) {
            const t = Math.min(1, (now - state.spinStartedAt) / state.spinDurationMs);
            const easeOut = 1 - Math.pow(1 - t, 3);
            const winIdx = EUROPEAN_WHEEL_ORDER.indexOf(state.winningNumber);
            const targetPocketAngle = winIdx * sliceAngle + sliceAngle / 2;

            wheelAngle = easeOut * Math.PI * 4;
            // Ball orbits opposite direction then drops into pocket
            const startBall = 0;
            const finalBall = wheelAngle + targetPocketAngle;
            ballAngle = startBall + (finalBall - startBall) * easeOut - (1 - easeOut) * Math.PI * 8;
            ballRadius = t < 0.72 ? 72 : 72 - ((t - 0.72) / 0.28) * 12;
          } else if (state.phase === 'result' && state.winningNumber !== null) {
            const winIdx = EUROPEAN_WHEEL_ORDER.indexOf(state.winningNumber);
            wheelAngle = 0;
            ballAngle = winIdx * sliceAngle + sliceAngle / 2;
            ballRadius = 60;
          }

          // Outer mahogany rim
          ctx.beginPath();
          ctx.arc(cx, cy, outerR + 4, 0, Math.PI * 2);
          ctx.fillStyle = '#451A03';
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = '#D4A024';
          ctx.stroke();

          // 37 European wheel pockets
          for (let i = 0; i < EUROPEAN_WHEEL_ORDER.length; i++) {
            const num = EUROPEAN_WHEEL_ORDER[i];
            const startA = wheelAngle + i * sliceAngle;
            const endA = startA + sliceAngle;
            const color = getNumberColor(num);

            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, outerR - 4, startA, endA);
            ctx.closePath();
            ctx.fillStyle =
              color === 'green' ? '#059669' : color === 'red' ? '#DC2626' : '#111827';
            ctx.fill();
            ctx.strokeStyle = '#D4A024';
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }

          // Inner brass cone
          ctx.beginPath();
          ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
          ctx.fillStyle = '#1C0B10';
          ctx.fill();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Brass turret spokes
          for (let s = 0; s < 4; s++) {
            const sa = wheelAngle + (s * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + Math.cos(sa) * 24, cy + Math.sin(sa) * 24);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(cx, cy, 8, 0, Math.PI * 2);
          ctx.fillStyle = '#FACC15';
          ctx.fill();

          // Winning number center readout
          if (state.phase === 'result' && state.winningNumber !== null) {
            ctx.fillStyle = '#14070B';
            ctx.fillRect(cx - 18, cy - 14, 36, 28);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(cx - 18, cy - 14, 36, 28);
            ctx.font = 'bold 14px "Silkscreen", monospace';
            ctx.fillStyle = '#FEF08A';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(state.winningNumber), cx, cy);
          }

          // Ivory Ball
          if (state.phase === 'spinning' || state.phase === 'result') {
            const bx = cx + Math.cos(ballAngle) * ballRadius;
            const by = cy + Math.sin(ballAngle) * ballRadius;
            ctx.beginPath();
            ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [state]);

  return (
    <canvas
      ref={canvasRef}
      width={184}
      height={184}
      className="pixelated w-44 h-44 shrink-0"
    />
  );
}

function ChipStack({ bets }: { bets: RouletteBet[] }) {
  if (bets.length === 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center flex-wrap gap-0.5 p-0.5">
      {bets.slice(0, 3).map((b) => (
        <span key={b.id} title={`${b.playerName}: $${b.amount}`} className="inline-flex">
          <PixelChip color={b.colorHex} label={b.initials} className="w-5 h-5" />
        </span>
      ))}
      {bets.length > 3 && (
        <span className="text-[8px] font-bold text-[#FEF08A] bg-black/80 px-1 rounded">
          +{bets.length - 3}
        </span>
      )}
    </div>
  );
}

export function RouletteHostView({ state }: { state: RouletteGameState }) {
  const [now, setNow] = useState(() => performance.now());

  useEffect(() => {
    if (!state.betTimerEndsAt) return;
    const id = window.setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(id);
  }, [state.betTimerEndsAt]);

  const secondsLeft = state.betTimerEndsAt
    ? Math.max(0, Math.ceil((state.betTimerEndsAt - now) / 1000))
    : null;

  const betsBySpot = (kind: RouletteBetKind, num?: number) =>
    state.bets.filter((b) => b.kind === kind && (num === undefined || b.number === num));

  // Classic 3-row European table layout (top row: 3,6..36; mid: 2,5..35; bot: 1,4..34)
  const rows = [3, 2, 1];

  return (
    <div className="snes-frame-emerald p-4 sm:p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-pixel text-[#FACC15]">RULETA EUROPEA (0–36)</span>
        <div className="flex items-center gap-3">
          {secondsLeft !== null && state.phase === 'betting' && (
            <span className="px-2.5 py-0.5 rounded bg-[#14070B] border border-[#FACC15] font-mono-tabular font-bold text-[#FACC15]">
              Apuestas abiertas: {secondsLeft}s
            </span>
          )}
          <span className="text-[#A7F3D0] font-medium">{state.statusMessage}</span>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row items-center gap-5">
        {/* Wheel + History */}
        <div className="flex flex-col items-center gap-2 shrink-0">
          <RouletteWheelCanvas state={state} />
          {state.history.length > 0 && (
            <div className="flex items-center gap-1">
              {state.history.map((h, i) => {
                const col = getNumberColor(h);
                return (
                  <span
                    key={`${h}-${i}`}
                    className={`w-6 h-6 rounded text-[10px] font-mono-tabular font-bold flex items-center justify-center border border-[#D4A024] ${
                      col === 'green'
                        ? 'bg-[#059669] text-white'
                        : col === 'red'
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#111827] text-white'
                    }`}
                  >
                    {h}
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* European Betting Felt Grid */}
        <div className="flex-1 w-full overflow-x-auto">
          <div className="min-w-[460px] space-y-1.5">
            <div className="grid grid-cols-13 gap-1">
              {/* Zero */}
              <div className="relative row-span-3 bg-[#059669] border border-[#FACC15] rounded flex items-center justify-center font-mono-tabular text-sm font-bold text-white">
                0
                <ChipStack bets={betsBySpot('straight', 0)} />
              </div>

              {rows.map((startRow) =>
                Array.from({ length: 12 }, (_, colIdx) => {
                  const num = colIdx * 3 + startRow;
                  const col = getNumberColor(num);
                  const isWinner = state.phase === 'result' && state.winningNumber === num;
                  return (
                    <div
                      key={num}
                      className={`relative h-9 rounded border flex items-center justify-center font-mono-tabular text-xs font-bold text-white ${
                        col === 'red' ? 'bg-[#B91C1C]' : 'bg-[#111827]'
                      } ${isWinner ? 'border-2 border-[#FACC15] ring-2 ring-[#FEF08A]' : 'border-[#D4A024]/60'}`}
                    >
                      {num}
                      <ChipStack bets={betsBySpot('straight', num)} />
                    </div>
                  );
                })
              )}
            </div>

            {/* Dozens */}
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { kind: 'dozen1', label: '1ª Docena (1-12)' },
                  { kind: 'dozen2', label: '2ª Docena (13-24)' },
                  { kind: 'dozen3', label: '3ª Docena (25-36)' },
                ] as const
              ).map((d) => (
                <div
                  key={d.kind}
                  className="relative h-8 bg-[#064E3B] border border-[#D4A024]/70 rounded flex items-center justify-center text-[11px] font-semibold text-[#FAF3E0]"
                >
                  {d.label}
                  <ChipStack bets={betsBySpot(d.kind)} />
                </div>
              ))}
            </div>

            {/* Even-Money Outside Bets */}
            <div className="grid grid-cols-6 gap-1">
              {(
                [
                  { kind: 'low', label: '1-18', bg: 'bg-[#064E3B]' },
                  { kind: 'even', label: 'PAR', bg: 'bg-[#064E3B]' },
                  { kind: 'red', label: 'ROJO', bg: 'bg-[#B91C1C]' },
                  { kind: 'black', label: 'NEGRO', bg: 'bg-[#111827]' },
                  { kind: 'odd', label: 'IMPAR', bg: 'bg-[#064E3B]' },
                  { kind: 'high', label: '19-36', bg: 'bg-[#064E3B]' },
                ] as const
              ).map((spot) => (
                <div
                  key={spot.kind}
                  className={`relative h-8 ${spot.bg} border border-[#D4A024]/70 rounded flex items-center justify-center text-[11px] font-bold text-white`}
                >
                  {spot.label}
                  <ChipStack bets={betsBySpot(spot.kind)} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RouletteControllerViewProps {
  state: RouletteGameState;
  playerId: string;
  playerBalance: number;
  onPlaceBet: (kind: RouletteBetKind, amount: number, number?: number) => void;
  onClearBets: () => void;
  onReady: () => void;
  onExit: () => void;
}

export function RouletteControllerView({
  state,
  playerId,
  playerBalance,
  onPlaceBet,
  onClearBets,
  onReady,
  onExit,
}: RouletteControllerViewProps) {
  const [chip, setChip] = useState(50);
  const [showNumbers, setShowNumbers] = useState(false);

  const myBets = state.bets.filter((b) => b.playerId === playerId);
  const myTotalBet = myBets.reduce((acc, b) => acc + b.amount, 0);
  const isReady = state.readyPlayerIds.includes(playerId);
  const canBet = state.phase === 'betting' && !isReady;
  const canExit = myBets.length === 0 && state.phase !== 'spinning';

  if (state.phase === 'spinning') {
    return (
      <div className="bg-[#062415] border border-[#D4A024] rounded-xl p-4 text-center space-y-2 max-w-md mx-auto w-full">
        <p className="font-pixel text-xs text-[#FACC15]">NO VA MÁS — GIRANDO</p>
        <p className="text-xs text-[#A7F3D0]">
          Tienes ${myTotalBet.toLocaleString()} apostados en esta ronda.
        </p>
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

  return (
    <div className="flex flex-col gap-2.5 w-full max-w-lg mx-auto">
      {/* Chip Selector */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {[10, 50, 100].map((amt) => (
            <button
              key={amt}
              type="button"
              disabled={!canBet}
              onClick={() => setChip(amt)}
              className={`min-h-[40px] px-3 rounded-full font-mono-tabular text-xs font-bold border-2 cursor-pointer ${
                chip === amt
                  ? 'bg-[#FACC15] border-white text-[#14070B]'
                  : 'bg-[#14070B] border-[#8C6218] text-[#FAF3E0]'
              }`}
            >
              ${amt}
            </button>
          ))}
        </div>
        <div className="text-right text-xs">
          <span className="font-mono-tabular text-[#34D399] font-bold">
            ${playerBalance.toLocaleString()}
          </span>
          {myTotalBet > 0 && (
            <span className="block font-mono-tabular text-[11px] text-[#FACC15]">
              Mesa: ${myTotalBet}
            </span>
          )}
        </div>
      </div>

      {/* Quick Outside Bets */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
        {(
          [
            { kind: 'red', label: 'ROJO (x2)', cls: 'bg-[#B91C1C] border-[#FCA5A5]' },
            { kind: 'black', label: 'NEGRO (x2)', cls: 'bg-[#111827] border-[#9CA3AF]' },
            { kind: 'even', label: 'PAR (x2)', cls: 'bg-[#064E3B] border-[#34D399]' },
            { kind: 'odd', label: 'IMPAR (x2)', cls: 'bg-[#064E3B] border-[#34D399]' },
            { kind: 'low', label: '1-18 (x2)', cls: 'bg-[#064E3B] border-[#34D399]' },
            { kind: 'high', label: '19-36 (x2)', cls: 'bg-[#064E3B] border-[#34D399]' },
          ] as const
        ).map((b) => (
          <button
            key={b.kind}
            type="button"
            disabled={!canBet || playerBalance < chip}
            onClick={() => onPlaceBet(b.kind, chip)}
            className={`min-h-[42px] rounded text-xs font-bold text-white border cursor-pointer active:scale-95 disabled:opacity-40 ${b.cls}`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Dozens + Straight Toggle */}
      <div className="grid grid-cols-4 gap-1.5">
        {(
          [
            { kind: 'dozen1', label: '1-12 x3' },
            { kind: 'dozen2', label: '13-24 x3' },
            { kind: 'dozen3', label: '25-36 x3' },
          ] as const
        ).map((d) => (
          <button
            key={d.kind}
            type="button"
            disabled={!canBet || playerBalance < chip}
            onClick={() => onPlaceBet(d.kind, chip)}
            className="min-h-[40px] rounded bg-[#1B3A2B] border border-[#D4A024] text-[11px] font-bold text-[#FEF08A] cursor-pointer disabled:opacity-40"
          >
            {d.label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowNumbers((v) => !v)}
          className="min-h-[40px] rounded bg-[#381421] border border-[#FACC15] text-[11px] font-bold text-[#FACC15] cursor-pointer"
        >
          {showNumbers ? 'Ocultar #' : 'Pleno x36'}
        </button>
      </div>

      {/* Straight Number Picker (0-36) */}
      {showNumbers && (
        <div className="bg-[#14070B] border border-[#8C6218] rounded-lg p-2 max-h-36 overflow-y-auto grid grid-cols-7 gap-1">
          {Array.from({ length: 37 }, (_, n) => {
            const col = getNumberColor(n);
            return (
              <button
                key={n}
                type="button"
                disabled={!canBet || playerBalance < chip}
                onClick={() => onPlaceBet('straight', chip, n)}
                className={`h-8 rounded font-mono-tabular text-xs font-bold text-white border border-white/30 cursor-pointer disabled:opacity-40 ${
                  col === 'green'
                    ? 'bg-[#059669]'
                    : col === 'red'
                      ? 'bg-[#DC2626]'
                      : 'bg-[#1F2937]'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      )}

      {/* Action Footer */}
      <div className="grid grid-cols-3 gap-2 pt-1">
        <button
          type="button"
          disabled={!canBet || myBets.length === 0}
          onClick={onClearBets}
          className="min-h-[44px] rounded-lg text-xs font-semibold bg-[#2C111B] border border-[#8C6218] text-[#E5D3B3] cursor-pointer disabled:opacity-40"
        >
          Limpiar
        </button>
        <button
          type="button"
          disabled={!canBet || myBets.length === 0}
          onClick={onReady}
          className="min-h-[44px] rounded-lg font-pixel text-xs snes-button-gold cursor-pointer disabled:opacity-40"
        >
          {isReady ? 'LISTO ✓' : 'LISTO'}
        </button>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] rounded-lg text-xs font-bold snes-button-velvet cursor-pointer"
        >
          Salir (B)
        </button>
      </div>
    </div>
  );
}
