import { ReactNode, useEffect, useRef } from 'react';

interface FitToBoxProps {
  children: ReactNode;
  /** Escala mínima antes de recurrir a una barra de desplazamiento (último recurso). */
  minScale?: number;
  /** Centra el contenido verticalmente cuando sobra espacio. */
  centerY?: boolean;
  className?: string;
  innerClassName?: string;
}

/**
 * IMPORTANTE: el contenedor padre debe ser `relative` y tener alto definido (p. ej. `flex-1 min-h-0`).
 *
 * Hace que su contenido SIEMPRE se adapte al espacio disponible en lugar de generar scroll.
 *
 * Encuentra la mayor escala (<= 1) con la que el contenido, maquetado a `ancho / escala`,
 * cabe en la altura de la caja. Así varios juegos abiertos a la vez (mosaico) se reducen
 * proporcionalmente en lugar de mostrar barras para subir y bajar.
 */
export function FitToBox({
  children,
  minScale = 0.3,
  centerY = false,
  className = '',
  innerClassName = '',
}: FitToBoxProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const sizer = sizerRef.current;
    const inner = innerRef.current;
    if (!box || !sizer || !inner) return;

    let raf = 0;

    const fit = () => {
      raf = 0;
      const cw = box.clientWidth;
      const ch = box.clientHeight;
      if (cw < 40 || ch < 40) return;

      // Altura natural a escala 1.
      inner.style.width = `${cw}px`;
      let naturalH = inner.offsetHeight;
      let scale = 1;

      if (naturalH > ch) {
        // Búsqueda binaria de la mayor escala que cabe (el contenido se reacomoda al ensancharse).
        let lo = minScale;
        let hi = 1;
        for (let i = 0; i < 9; i++) {
          const mid = (lo + hi) / 2;
          inner.style.width = `${cw / mid}px`;
          const h = inner.offsetHeight * mid;
          if (h <= ch) lo = mid;
          else hi = mid;
        }
        scale = lo;
        inner.style.width = `${cw / scale}px`;
        naturalH = inner.offsetHeight;
      }

      const scaledH = naturalH * scale;
      const overflows = scaledH > ch + 1;

      inner.style.transformOrigin = 'top left';
      inner.style.transform = scale < 1 ? `scale(${scale})` : 'none';
      sizer.style.height = `${scaledH}px`;
      sizer.style.marginTop =
        centerY && !overflows ? `${Math.max(0, (ch - scaledH) / 2)}px` : '0px';
      // El scroll solo aparece si ni a la escala mínima cabe.
      box.style.overflowY = overflows ? 'auto' : 'hidden';
    };

    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(fit);
    };

    const ro = new ResizeObserver(schedule);
    ro.observe(box);
    ro.observe(inner);
    schedule();

    return () => {
      ro.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [minScale, centerY]);

  return (
    <div ref={boxRef} className={`absolute inset-0 overflow-hidden ${className}`}>
      <div ref={sizerRef} className="relative w-full">
        <div ref={innerRef} className={innerClassName}>
          {children}
        </div>
      </div>
    </div>
  );
}
