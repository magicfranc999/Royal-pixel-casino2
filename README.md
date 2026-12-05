# Royal Pixel Casino — edición VGA años 90

Casino multijugador pixel art con estética de juego de PC de los 90 (VGA, tramado, biseles tipo Windows 95).

## Ejecutar para pruebas

```bash
npm install        # o: bun install
npm run dev        # http://localhost:3000
npm run lint       # chequeo de tipos (tsc --noEmit)
```

## Dónde está la estética

| Archivo | Qué contiene |
| --- | --- |
| `src/index.css` | Sistema de UI: paneles/botones biselados (`snes-*`), barras de título (`vga-titlebar`), campos hundidos (`vga-inset`), fieltro de mesa (`vga-table`), esquinas escalonadas (`vga-notch-*`), scanlines CRT, scrollbars, radios en 0 |
| `src/game/casinoMap.ts` | Piso, paredes, medallón, palmeras y viñeta tramada |
| `src/game/stationArt.ts` | Arte de las 8 mesas (slots, ruleta, caballos, póker, blackjack, mayor/menor, cajero, truco) con animaciones |
| `src/game/sprites.ts` | Personajes y guardia con pasada de pulido VGA (contorno, luz, sombra, tramado) |
| `src/components/PixelSprite.tsx` | Renderizador de bitmaps ASCII + símbolos de slots + ficha de casino |
| `src/components/minigames/*` | Vistas de cada minijuego usando los estilos anteriores |

## Cambios de esta versión

- **Juegos que se adaptan a la pantalla**: nuevo `src/components/FitToBox.tsx`. Cada mesa del mosaico (y el modal de Slots / Mayor o Menor) se escala automáticamente para caber en su panel, así que ya no aparecen barras para subir y bajar. El mosaico reparte toda la pantalla (`HostView.tsx`) y el minimapa del lobby ocupa una celda propia (o un PiP ocultable si hay 6+ mesas).
- **Slots**: corregida la auto-repetición de la tecla Espacio/Enter (al entrar a la mesa giraba solo y gastaba la apuesta), el doble disparo cuando un botón tenía el foco, y la tecla Espacio ahora usa la apuesta elegida en pantalla (antes usaba siempre $50). Aviso visible cuando el saldo no alcanza.
- **Cartas nuevas** (`src/components/minigames/cardArt.ts`, `PixelCard.tsx`, `SpanishPixelCard.tsx`):
  - Baraja inglesa: índices clásicos, pips en la disposición real, ases grandes, J/Q/K con figuras dobles y reverso azul.
  - Baraja española (Fournier): oros, copas, espadas y bastos con disposición real, ases con corona de laurel y cinta, figuras de sota, caballo y rey, y reverso.
