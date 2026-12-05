import { useEffect, useRef } from 'react';
import { CASINO_STATIONS, GameRegistry } from '../game/GameRegistry';
import {
  drawCasinoStation,
  getStaticFloorCanvas,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  TILE_SIZE,
} from '../game/casinoMap';
import {
  getCharacterSpriteCanvas,
  getGuardSpriteCanvas,
  SPRITE_H,
  SPRITE_W,
} from '../game/sprites';
import { CoinParticle, GuardEscortState, PlayerState, StationId } from '../types/casino';

interface CasinoCanvasProps {
  playersRef: React.MutableRefObject<Map<string, PlayerState>>;
  guardsRef: React.MutableRefObject<GuardEscortState[]>;
  particlesRef: React.MutableRefObject<CoinParticle[]>;
  isSoloMode: boolean;
}

export function CasinoCanvas({
  playersRef,
  guardsRef,
  particlesRef,
  isSoloMode,
}: CasinoCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;

    const renderFrame = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = false;

          // 1. Static pre-rendered SNES floor, carpet, walls & palms
          const floor = getStaticFloorCanvas();
          ctx.drawImage(floor, 0, 0);

          const players = Array.from(playersRef.current.values()).filter(
            (p) => !p.hasLeftFloor
          );
          const highlightedStations = new Set<StationId>();
          let topNetWorth = -Infinity;
          let leaderId: string | null = null;

          for (const p of players) {
            if (p.nearbyStationId && p.status === 'active') {
              highlightedStations.add(p.nearbyStationId);
            }
            const net = p.balance - p.debt;
            if (p.status === 'active' && net > topNetWorth) {
              topNetWorth = net;
              leaderId = p.id;
            }
          }

          // 2. Draw all 8 interactive casino stations
          const occupantsMap = GameRegistry.getAllOccupantsSnapshot();
          for (const st of CASINO_STATIONS) {
            const occCount = occupantsMap[st.id]?.length ?? 0;
            drawCasinoStation(ctx, st, timeMs, highlightedStations.has(st.id), occCount);
          }

          // 3. Y-sort players and active security guards for top-down depth
          type RenderEntity =
            | { kind: 'player'; y: number; data: PlayerState }
            | { kind: 'guard'; y: number; data: GuardEscortState };

          const entities: RenderEntity[] = [
            ...players.map((p) => ({ kind: 'player' as const, y: p.y, data: p })),
            ...guardsRef.current
              .filter((g) => g.phase !== 'done')
              .map((g) => ({ kind: 'guard' as const, y: g.y, data: g })),
          ].sort((a, b) => a.y - b.y);

          for (const entity of entities) {
            if (entity.kind === 'player') {
              const p = entity.data;
              const drawX = Math.round(p.x - SPRITE_W / 2);
              const drawY = Math.round(p.y - SPRITE_H + 5);

              // Drop shadow
              ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
              ctx.fillRect(Math.round(p.x - 5), Math.round(p.y + 2), 10, 4);

              // 16-bit character sprite
              const sprite = getCharacterSpriteCanvas(
                p.colorId,
                p.dir,
                p.isMoving ? p.walkFrame : 0
              );
              ctx.drawImage(sprite, drawX, drawY);

              // Leader gold crown
              if (players.length > 1 && p.id === leaderId) {
                const cx = Math.round(p.x);
                const cy = drawY - 12;
                ctx.fillStyle = '#FACC15';
                ctx.fillRect(cx - 4, cy + 2, 8, 2);
                ctx.fillRect(cx - 4, cy, 2, 2);
                ctx.fillRect(cx - 1, cy - 1, 2, 3);
                ctx.fillRect(cx + 2, cy, 2, 2);
              }

              // Floating nameplate
              ctx.font = 'bold 7px "Silkscreen", monospace';
              const displayName = p.name.slice(0, 12);
              const nameW = Math.ceil(ctx.measureText(displayName).width);
              const boxW = nameW + 6;
              const boxX = Math.round(p.x - boxW / 2);
              const boxY = drawY - 9;

              ctx.fillStyle = 'rgba(20, 7, 11, 0.88)';
              ctx.fillRect(boxX, boxY, boxW, 9);
              ctx.fillStyle =
                p.status === 'eliminated'
                  ? '#FDA4AF'
                  : p.debt > 0
                    ? '#FBBF24'
                    : p.activeStationId
                      ? '#34D399'
                      : '#FAF3E0';
              ctx.textBaseline = 'top';
              ctx.fillText(displayName, boxX + 3, boxY + 1);

              // Animated Pixel Activity Bubble when playing mobile_arcade (Slots / Hi-Lo) on phone
              if (
                p.status === 'active' &&
                (p.activeStationId === 'slots' || p.activeStationId === 'high_low')
              ) {
                const floatY = Math.round(Math.sin(timeMs / 210) * 1.5);
                const abX = Math.round(p.x - 11);
                const abY = Math.max(4, boxY - 15 + floatY);

                // Speech bubble frame
                ctx.fillStyle = '#14070B';
                ctx.fillRect(abX, abY, 22, 12);
                ctx.strokeStyle = '#FACC15';
                ctx.lineWidth = 1;
                ctx.strokeRect(abX + 0.5, abY + 0.5, 21, 11);
                // Little pointer
                ctx.fillStyle = '#FACC15';
                ctx.fillRect(Math.round(p.x - 1), abY + 12, 2, 2);

                if (p.activeStationId === 'slots') {
                  // 3 spinning mini reel blocks
                  const step = Math.floor(timeMs / 170);
                  const cols = ['#EF4444', '#38BDF8', '#FACC15', '#34D399'];
                  for (let r = 0; r < 3; r++) {
                    ctx.fillStyle = '#FFFBEB';
                    ctx.fillRect(abX + 3 + r * 6, abY + 2, 4, 8);
                    ctx.fillStyle = cols[(step + r) % cols.length];
                    ctx.fillRect(abX + 4 + r * 6, abY + 4 + ((step + r) % 3), 2, 3);
                  }
                } else {
                  // Flipping mini playing cards (Hi-Lo)
                  const flip = Math.floor(timeMs / 260) % 2 === 0;
                  ctx.fillStyle = '#FFFBEB';
                  ctx.fillRect(abX + 4, abY + 2, 6, 8);
                  ctx.fillStyle = flip ? '#DC2626' : '#1E293B';
                  ctx.fillRect(abX + 6, abY + 4, 2, 3);

                  ctx.fillStyle = '#FFFBEB';
                  ctx.fillRect(abX + 12, abY + 2, 6, 8);
                  ctx.fillStyle = flip ? '#16A34A' : '#DC2626';
                  ctx.fillRect(abX + 14, abY + 4, 2, 3);
                }
              }
            } else {
              // Security Guard Sprite + Speech Bubble
              const g = entity.data;
              const drawX = Math.round(g.x - SPRITE_W / 2);
              const drawY = Math.round(g.y - SPRITE_H + 5);

              ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
              ctx.fillRect(Math.round(g.x - 5), Math.round(g.y + 2), 10, 4);

              const guardSprite = getGuardSpriteCanvas(
                g.dir,
                g.phase === 'dialogue' ? 0 : g.walkFrame
              );
              ctx.drawImage(guardSprite, drawX, drawY);

              // Guard Badge tag
              ctx.font = 'bold 6px "Silkscreen", monospace';
              const tag = 'SEGURIDAD';
              const tw = Math.ceil(ctx.measureText(tag).width);
              const bx = Math.round(g.x - (tw + 6) / 2);
              const by = drawY - 9;
              ctx.fillStyle = '#1E3A8A';
              ctx.fillRect(bx, by, tw + 6, 8);
              ctx.fillStyle = '#FACC15';
              ctx.textBaseline = 'top';
              ctx.fillText(tag, bx + 3, by + 1);

              // Speech bubble during dialogue & escort
              if (g.phase === 'dialogue' || g.phase === 'escorting') {
                ctx.font = 'bold 8px "Plus Jakarta Sans", sans-serif';
                const msg = g.speechText;
                const mw = Math.ceil(ctx.measureText(msg).width);
                const bw = mw + 14;
                const bh = 16;
                const bubbleX = Math.max(
                  TILE_SIZE + 2,
                  Math.min(LOGICAL_WIDTH - TILE_SIZE - bw - 2, Math.round(g.x - bw / 2))
                );
                const bubbleY = Math.max(TILE_SIZE + 2, by - 20);

                ctx.fillStyle = '#FFFBEB';
                ctx.fillRect(bubbleX, bubbleY, bw, bh);
                ctx.strokeStyle = '#DC2626';
                ctx.lineWidth = 1.5;
                ctx.strokeRect(bubbleX + 0.5, bubbleY + 0.5, bw - 1, bh - 1);

                // Pointer triangle
                ctx.fillStyle = '#FFFBEB';
                ctx.fillRect(Math.round(g.x - 2), bubbleY + bh, 4, 3);

                ctx.fillStyle = '#7F1D1D';
                ctx.textBaseline = 'middle';
                ctx.fillText(msg, bubbleX + 7, bubbleY + bh / 2);
              }
            }
          }

          // 4. Interaction prompt balloons ("Pulsa A para jugar [Nombre]")
          const shownStationPrompt = new Set<StationId>();
          for (const p of players) {
            if (!p.nearbyStationId || p.activeStationId || p.status !== 'active') continue;
            if (shownStationPrompt.has(p.nearbyStationId)) continue;
            shownStationPrompt.add(p.nearbyStationId);

            const station = GameRegistry.getStation(p.nearbyStationId);
            if (!station) continue;

            const promptText = isSoloMode
              ? `Espacio / A: ${station.name}`
              : `Pulsa A para jugar ${station.name}`;

            ctx.font = 'bold 8px "Plus Jakarta Sans", sans-serif';
            const tw = Math.ceil(ctx.measureText(promptText).width);
            const bw = tw + 14;
            const bh = 16;

            const stationCenterX = (station.tileX + station.tileW / 2) * TILE_SIZE;
            const stationBottomY = (station.tileY + station.tileH) * TILE_SIZE;
            const bx = Math.max(
              TILE_SIZE + 2,
              Math.min(LOGICAL_WIDTH - TILE_SIZE - bw - 2, Math.round(stationCenterX - bw / 2))
            );
            const floatOffset = Math.round(Math.sin(timeMs / 240) * 1.5);
            const by = Math.min(LOGICAL_HEIGHT - bh - 4, stationBottomY + 4 + floatOffset);

            ctx.fillStyle = '#14070B';
            ctx.fillRect(bx, by, bw, bh);
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 1;
            ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

            ctx.fillStyle = '#FEF08A';
            ctx.textBaseline = 'middle';
            ctx.fillText(promptText, bx + 7, by + bh / 2);
          }

          // 5. Pixel Gold Coins / Chip Burst Particles
          for (const pt of particlesRef.current) {
            const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife));
            ctx.save();
            ctx.globalAlpha = alpha;
            const px = Math.round(pt.x);
            const py = Math.round(pt.y);

            if (pt.label) {
              ctx.font = 'bold 8px "Silkscreen", monospace';
              ctx.fillStyle = '#14070B';
              ctx.fillText(pt.label, px + 1, py + 1);
              ctx.fillStyle = pt.colorHex ?? '#FACC15';
              ctx.fillText(pt.label, px, py);
            } else {
              // Spinning 16-bit gold coin
              const spinW = Math.floor(pt.life * 16) % 2 === 0 ? 5 : 3;
              ctx.fillStyle = '#92400E';
              ctx.fillRect(px - Math.floor(spinW / 2) - 1, py - 3, spinW + 2, 7);
              ctx.fillStyle = '#FACC15';
              ctx.fillRect(px - Math.floor(spinW / 2), py - 2, spinW, 5);
              ctx.fillStyle = '#FEF9C3';
              ctx.fillRect(px, py - 1, 1, 2);
            }
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [playersRef, guardsRef, particlesRef, isSoloMode]);

  return (
    <canvas
      ref={canvasRef}
      width={LOGICAL_WIDTH}
      height={LOGICAL_HEIGHT}
      className="pixelated w-full h-full object-contain rounded-lg border-2 border-[#D4A024] bg-[#14070B] shadow-2xl"
    />
  );
}
