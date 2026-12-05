import { useState } from 'react';
import { Check, Download, Gamepad2, Maximize2, Minimize2, Monitor, Share2, Tv, Users, X } from 'lucide-react';
import { retroSfx } from '../audio/retroSfx';
import { CASINO_STATIONS } from '../game/GameRegistry';
import { useFullscreen } from '../hooks/useFullscreen';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getShareBaseUrl } from '../net/shareUrl';
import { AVATAR_PALETTES, RoomSettings } from '../types/casino';
import { SpritePreview } from './SpritePreview';

interface StartScreenProps {
  onStartSolo: (profile: { name: string; colorId: string }, settings: RoomSettings) => void;
  onCreateHostRoom: (settings: RoomSettings) => void;
  onOpenController: (roomCode: string) => void;
  generatedRoomCode: string;
}

export function StartScreen({
  onStartSolo,
  onCreateHostRoom,
  onOpenController,
  generatedRoomCode,
}: StartScreenProps) {
  const [startingMoney, setStartingMoney] = useState(1500);
  const [victoryGoal, setVictoryGoal] = useState(5000);
  const [maxDebt, setMaxDebt] = useState(1000);
  const [repaymentPercentage, setRepaymentPercentage] = useState(25);
  const [graceRounds, setGraceRounds] = useState(5);

  const [soloName, setSoloName] = useState('Jugador 1');
  const [soloColorId, setSoloColorId] = useState(AVATAR_PALETTES[0].id);
  const [joinCode, setJoinCode] = useState('');
  const [shareCopied, setShareCopied] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);

  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const buildSettings = (): RoomSettings => {
    const safeStart = Math.max(100, Math.round(startingMoney) || 1500);
    return {
      roomCode: generatedRoomCode,
      startingMoney: safeStart,
      victoryGoal: Math.max(safeStart + 500, Math.round(victoryGoal) || 5000),
      maxDebt: Math.max(250, Math.round(maxDebt) || 1000),
      repaymentPercentage: Math.min(50, Math.max(10, Math.round(repaymentPercentage) || 25)),
      graceRounds: Math.min(15, Math.max(1, Math.round(graceRounds) || 5)),
    };
  };

  const handleLaunchHost = () => {
    retroSfx.playConfirm();
    onCreateHostRoom(buildSettings());
  };

  const handleLaunchSolo = () => {
    retroSfx.playConfirm();
    onStartSolo(
      { name: soloName.trim() || 'Jugador 1', colorId: soloColorId },
      buildSettings()
    );
  };

  const handleJoinController = (e: React.FormEvent) => {
    e.preventDefault();
    retroSfx.playConfirm();
    onOpenController(joinCode.trim().toUpperCase());
  };

  return (
    <div className="min-h-screen w-full casino-carpet-bg flex flex-col justify-between">
      <div className="max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 sm:py-10 flex flex-col gap-9">
        {/* Grand 16-bit Marquee Header */}
        <header className="text-center space-y-4">
          <h1 className="font-pixel text-2xl sm:text-4xl lg:text-5xl text-[#FFE27A] tracking-tight leading-tight text-balance"
            style={{
              textShadow:
                '1px 1px 0 #fff8c9, 2px 2px 0 #E3B341, 3px 3px 0 #B8861C, 4px 4px 0 #7C5313, 5px 5px 0 #4C0519, 6px 6px 0 #0C0306, 7px 7px 0 #0C0306',
            }}>
            ROYAL PIXEL CASINO
          </h1>

          <div className="pt-2 flex items-center justify-center gap-4 sm:gap-6">
            {AVATAR_PALETTES.slice(0, 6).map((pal, idx) => (
              <SpritePreview
                key={pal.id}
                colorId={pal.id}
                direction="down"
                animate={idx % 2 === 0}
                scale={2}
              />
            ))}
          </div>

          {/* Action Toolbar: Fullscreen, Share App, Download PWA App */}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                retroSfx.playButtonClick();
                void toggleFullscreen();
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#210c13] hover:bg-[#381421] border border-[#8C6218] text-[#FAF3E0] flex items-center gap-2 cursor-pointer transition-colors shadow"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4 text-[#FACC15]" /> : <Maximize2 className="w-4 h-4 text-[#FACC15]" />}
              <span>{isFullscreen ? 'Salir de Pantalla Completa' : 'Pantalla Completa'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                retroSfx.playButtonClick();
                const shareUrl = getShareBaseUrl();
                const shareData = {
                  title: 'Royal Pixel Casino',
                  text: '¡Únete a mi partida multijugador en Royal Pixel Casino!',
                  url: shareUrl,
                };
                if (navigator.share) {
                  try {
                    await navigator.share(shareData);
                    return;
                  } catch {
                    // user cancelled or share failed
                  }
                }
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  setShareCopied(true);
                  window.setTimeout(() => setShareCopied(false), 2000);
                } catch {
                  // ignore
                }
              }}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#210c13] hover:bg-[#381421] border border-[#8C6218] text-[#FAF3E0] flex items-center gap-2 cursor-pointer transition-colors shadow"
            >
              {shareCopied ? <Check className="w-4 h-4 text-[#34D399]" /> : <Share2 className="w-4 h-4 text-[#34D399]" />}
              <span>{shareCopied ? '¡Enlace Copiado!' : 'Compartir App'}</span>
            </button>

            {(!isInstalled || isIOS) && (
              <button
                type="button"
                onClick={async () => {
                  retroSfx.playButtonClick();
                  if (isInstallable) {
                    await install();
                  } else {
                    setShowInstallModal(true);
                  }
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-bold snes-button-gold flex items-center gap-2 cursor-pointer shadow"
              >
                <Download className="w-4 h-4 text-[#14070B]" />
                <span>Descargar App</span>
              </button>
            )}
          </div>
        </header>

        {/* Install Instructions Modal for iOS / iframe / webview */}
        {showInstallModal && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowInstallModal(false)}
          >
            <div
              className="snes-frame rounded-xl max-w-md w-full p-6 flex flex-col items-center text-center gap-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-full flex items-center justify-between">
                <h2 className="font-pixel text-sm text-[#FACC15]">INSTALAR ROYAL PIXEL CASINO</h2>
                <button
                  type="button"
                  onClick={() => setShowInstallModal(false)}
                  className="p-1.5 rounded hover:bg-[#381421] text-[#E5D3B3] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 bg-[#210c13] border border-[#8C6218] rounded-lg text-xs text-[#E5D3B3] space-y-2.5 text-left leading-relaxed">
                {isIOS ? (
                  <>
                    <p className="font-semibold text-[#FACC15]">Para instalar en iPhone / iPad (Safari):</p>
                    <p>1. Toca el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba) en la barra de Safari.</p>
                    <p>2. Desliza y selecciona <strong>Agregar a inicio</strong>.</p>
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-[#FACC15]">Instalación en PC / Android:</p>
                    <p>Si tu navegador no muestra el aviso automático, puedes instalar la PWA haciendo clic en el menú (⋮) de tu navegador y eligiendo <strong>Instalar aplicación</strong> o <strong>Agregar a la pantalla principal</strong>.</p>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowInstallModal(false)}
                className="w-full py-2.5 rounded font-semibold text-xs snes-button-gold cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}

        {/* Three Primary Play Mode Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {/* Option 1: 1 Jugador (PC) */}
          <div className="snes-frame rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-pixel text-sm text-[#FACC15]">1 JUGADOR (PC)</h2>
                <Monitor className="w-5 h-5 text-[#FACC15]" />
              </div>
              <p className="text-xs sm:text-sm text-[#E5D3B3] leading-relaxed">
                Entra directo al lobby con las reglas económicas elegidas. Usa WASD o Flechas y Espacio para interactuar.
              </p>

              <div className="space-y-3 pt-1">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#E5D3B3]">Nombre</span>
                  <input
                    type="text"
                    maxLength={14}
                    value={soloName}
                    onChange={(e) => setSoloName(e.target.value)}
                    className="w-full h-10 px-3 rounded bg-[#14070B] border border-[#8C6218] focus:border-[#FACC15] focus:outline-none text-sm text-[#FAF3E0]"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#E5D3B3] block">Color de Traje</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {AVATAR_PALETTES.slice(0, 6).map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() => {
                          retroSfx.playButtonClick();
                          setSoloColorId(pal.id);
                        }}
                        aria-label={pal.label}
                        className={`w-8 h-8 rounded border-2 cursor-pointer transition-transform ${
                          soloColorId === pal.id
                            ? 'border-white scale-110'
                            : 'border-[#4A1C2A] opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: pal.swatchHex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchSolo}
              className="w-full h-11 rounded-lg font-pixel text-xs snes-button-emerald cursor-pointer whitespace-nowrap"
            >
              ENTRAR AL LOBBY
            </button>
          </div>

          {/* Option 2: Crear Sala (Pantalla TV / Host) with full Economic Config */}
          <div className="snes-frame-emerald rounded-xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-pixel text-sm text-[#FACC15]">CREAR SALA (TV / HOST)</h2>
                <Tv className="w-5 h-5 text-[#FACC15]" />
              </div>
              <p className="text-xs text-[#D1FAE5] leading-relaxed">
                Configura la economía del casino antes de abrir la sala principal y el QR para los celulares.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#A7F3D0] block">Saldo Inicial ($)</span>
                  <input
                    type="number"
                    min={100}
                    max={50000}
                    step={100}
                    value={startingMoney}
                    onChange={(e) => setStartingMoney(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded bg-[#062415] border border-[#D4A024] focus:border-[#FDE047] focus:outline-none font-mono-tabular text-sm font-bold text-[#FACC15]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#A7F3D0] block">Meta Victoria ($)</span>
                  <input
                    type="number"
                    min={500}
                    max={250000}
                    step={500}
                    value={victoryGoal}
                    onChange={(e) => setVictoryGoal(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded bg-[#062415] border border-[#D4A024] focus:border-[#FDE047] focus:outline-none font-mono-tabular text-sm font-bold text-[#FACC15]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#A7F3D0] block">Tope Deuda ($)</span>
                  <input
                    type="number"
                    min={250}
                    max={25000}
                    step={250}
                    value={maxDebt}
                    onChange={(e) => setMaxDebt(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded bg-[#062415] border border-[#D4A024] focus:border-[#FDE047] focus:outline-none font-mono-tabular text-sm font-bold text-[#FBBF24]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-medium text-[#A7F3D0] block">Rondas de Gracia</span>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    step={1}
                    value={graceRounds}
                    onChange={(e) => setGraceRounds(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded bg-[#062415] border border-[#D4A024] focus:border-[#FDE047] focus:outline-none font-mono-tabular text-sm font-bold text-[#FAF3E0]"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#A7F3D0]">
                  <span>Devolución Automática de Deuda</span>
                  <span className="font-mono-tabular font-bold text-[#FACC15]">
                    {repaymentPercentage}%
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={50}
                  step={5}
                  value={repaymentPercentage}
                  onChange={(e) => setRepaymentPercentage(Number(e.target.value))}
                  className="w-full accent-[#FACC15] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#6EE7B7] font-mono-tabular">
                  <span>10%</span>
                  <span>25%</span>
                  <span>50%</span>
                </div>
              </label>

              <div className="flex items-center justify-between text-xs text-[#A7F3D0] pt-1 border-t border-[#14532D]">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Código asignado
                </span>
                <span className="font-mono-tabular font-bold tracking-widest text-[#FACC15]">
                  {generatedRoomCode}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunchHost}
              className="w-full h-11 rounded-lg font-pixel text-xs snes-button-gold cursor-pointer whitespace-nowrap"
            >
              ABRIR SALA TV
            </button>
          </div>

          {/* Option 3: Unirse como Control (Celular) */}
          <form
            onSubmit={handleJoinController}
            className="snes-frame rounded-xl p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-pixel text-sm text-[#FACC15]">CONTROL MÓVIL</h2>
                <Gamepad2 className="w-5 h-5 text-[#FACC15]" />
              </div>
              <p className="text-xs sm:text-sm text-[#E5D3B3] leading-relaxed">
                ¿Ya tienes una sala abierta en otra pantalla? Ingresa el código de 4 letras o escanea el QR desde tu teléfono.
              </p>

              <label className="block space-y-1.5 pt-1">
                <span className="text-xs font-medium text-[#E5D3B3]">Código de Sala (4 letras)</span>
                <input
                  type="text"
                  maxLength={4}
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                  placeholder="Ej. XKQM"
                  className="w-full h-11 px-3 rounded bg-[#14070B] border border-[#8C6218] focus:border-[#FACC15] focus:outline-none font-mono-tabular text-lg font-bold tracking-[0.25em] text-center text-[#FACC15] uppercase"
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-lg font-pixel text-xs snes-button-velvet cursor-pointer whitespace-nowrap"
            >
              UNIRSE COMO CONTROL
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
