import { SpanishCard, SpanishSuit } from '../../types/minigames';
import { spanishBackUri, spanishCardUri } from './cardArt';

interface SpanishPixelCardProps {
  card?: SpanishCard;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  disabled?: boolean;
  highlight?: boolean;
}

export function getSpanishSuitLabel(suit: SpanishSuit): string {
  switch (suit) {
    case 'espada':
      return 'Espada';
    case 'basto':
      return 'Basto';
    case 'oro':
      return 'Oro';
    case 'copa':
      return 'Copa';
  }
}

export function getSpanishCardName(card: SpanishCard): string {
  return `${card.value} de ${getSpanishSuitLabel(card.suit)}`;
}

/** Carta de baraja española (Fournier) dibujada en vectores: oros, copas, espadas y bastos. */
export function SpanishPixelCard({
  card,
  faceDown = false,
  size = 'md',
  onClick,
  disabled = false,
  highlight = false,
}: SpanishPixelCardProps) {
  const dims =
    size === 'sm'
      ? 'w-12'
      : size === 'lg'
        ? 'w-24 sm:w-28'
        : 'w-[4.5rem]';

  const face = !faceDown && card ? card : null;

  const interactiveClasses = onClick
    ? disabled
      ? 'opacity-60 cursor-not-allowed'
      : 'cursor-pointer hover:-translate-y-1.5 active:translate-y-0 transition-transform'
    : '';

  const ring = highlight ? 'ring-2 ring-[#34D399] ring-offset-0' : '';

  const art = (
    <img
      src={face ? spanishCardUri(face) : spanishBackUri()}
      alt={face ? getSpanishCardName(face) : 'Carta boca abajo'}
      draggable={false}
      className="block h-auto w-full select-none"
    />
  );

  const frameClass = `${dims} aspect-[100/156] rounded-[6%] shrink-0 select-none ${ring} ${interactiveClasses}`;
  const frameStyle = { filter: 'drop-shadow(2px 3px 0 rgba(12,3,6,0.7))' } as const;

  if (onClick) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        aria-label={face ? `Jugar ${getSpanishCardName(face)}` : 'Jugar carta tapada'}
        className={frameClass}
        style={frameStyle}
      >
        {art}
      </button>
    );
  }

  return (
    <div className={frameClass} style={frameStyle}>
      {art}
    </div>
  );
}
