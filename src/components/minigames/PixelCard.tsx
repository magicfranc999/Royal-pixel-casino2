import { PlayingCard } from '../../types/minigames';
import { englishBackUri, englishCardUri } from './cardArt';

interface PixelCardProps {
  card?: PlayingCard;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const SUIT_NAME: Record<PlayingCard['suit'], string> = {
  spades: 'picas',
  hearts: 'corazones',
  diamonds: 'diamantes',
  clubs: 'tréboles',
};

function rankName(rank: number): string {
  if (rank === 1) return 'As';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  return String(rank);
}

/** Carta de baraja inglesa (póker) dibujada en vectores: índices, pips y figuras reales. */
export function PixelCard({ card, faceDown = false, size = 'md' }: PixelCardProps) {
  const dims =
    size === 'sm'
      ? 'w-11'
      : size === 'lg'
        ? 'w-24 sm:w-28'
        : 'w-16';

  const face = !faceDown && card ? card : null;

  return (
    <img
      src={face ? englishCardUri(face) : englishBackUri()}
      alt={face ? `${rankName(face.rank)} de ${SUIT_NAME[face.suit]}` : 'Carta boca abajo'}
      draggable={false}
      className={`${dims} aspect-[100/140] h-auto shrink-0 select-none`}
      style={{ filter: 'drop-shadow(2px 3px 0 rgba(12,3,6,0.7))' }}
    />
  );
}
