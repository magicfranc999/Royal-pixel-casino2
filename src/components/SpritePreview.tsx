import { useEffect, useRef } from 'react';
import { getCharacterSpriteCanvas, SPRITE_H, SPRITE_W } from '../game/sprites';
import { Direction } from '../types/casino';

interface SpritePreviewProps {
  colorId: string;
  direction?: Direction;
  animate?: boolean;
  scale?: number;
  className?: string;
}

export function SpritePreview({
  colorId,
  direction = 'down',
  animate = false,
  scale = 2,
  className = '',
}: SpritePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let frame = 0;
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, SPRITE_W, SPRITE_H);
      const sprite = getCharacterSpriteCanvas(colorId, direction, animate ? frame : 0);
      ctx.drawImage(sprite, 0, 0);
    };

    draw();
    if (!animate) return;

    const id = window.setInterval(() => {
      frame = (frame + 1) % 3;
      draw();
    }, 190);

    return () => clearInterval(id);
  }, [colorId, direction, animate]);

  return (
    <canvas
      ref={canvasRef}
      width={SPRITE_W}
      height={SPRITE_H}
      style={{
        width: SPRITE_W * scale,
        height: SPRITE_H * scale,
      }}
      className={`pixelated shrink-0 ${className}`}
    />
  );
}
