import type { CSSProperties } from 'react';
import { RANK_LABEL, SUIT_COLOR, SUIT_NAME, type Card } from '../../game/cards';
import { BackArt, FaceArt } from './CardArt';

interface CardProps {
  size?: 'sm' | 'md' | 'lg';
  onClick?: () => void;
  disabled?: boolean;
  id?: string;
  delay?: number;
  zIndex?: number;
}

interface FaceProps extends CardProps {
  card: Card;
  selected?: boolean;
  tilt?: number;
  badge?: string;
  extraClass?: string;
  binhIndex?: number;
  meldGroup?: number;
  compact?: boolean;
}

function style(delay?: number, zIndex?: number, tilt?: number): CSSProperties {
  const css = {
    zIndex,
    '--deal-delay': delay === undefined ? undefined : `${delay}ms`,
    '--tilt': tilt === undefined ? undefined : `${tilt}deg`,
  };
  return css;
}

export function CardFace({
  card, size = 'md', selected, onClick, id, disabled, delay, zIndex, tilt, badge, extraClass, binhIndex, compact, meldGroup,
}: FaceProps) {
  const Tag = onClick ? 'button' : 'div';
  const className = [
    'card', `card-${size}`, `is-${SUIT_COLOR[card.s]}`, selected && 'is-selected',
    onClick && !disabled && 'is-interactive', delay !== undefined && (tilt === undefined ? 'anim-deal' : 'anim-play'), extraClass,
  ].filter(Boolean).join(' ');
  return (
    <Tag type={onClick ? 'button' : undefined} className={className} style={style(delay, zIndex, tilt)}
      id={id} data-card-id={card.id} data-binh-idx={binhIndex} data-meld={meldGroup}
      aria-label={`${RANK_LABEL[card.r]} ${SUIT_NAME[card.s]}${meldGroup ? ', phỏm ' + meldGroup : ''}`}
      aria-pressed={onClick ? !!selected : undefined} disabled={disabled} onClick={onClick}>
      <span className="card-inner"><FaceArt card={card} badge={badge} compact={compact} /></span>
    </Tag>
  );
}

export function CardBack({ size = 'md', onClick, disabled, id }: CardProps) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag type={onClick ? 'button' : undefined} id={id} onClick={onClick} disabled={disabled}
      aria-label={onClick ? 'Bốc bài từ nọc' : undefined} aria-hidden={!onClick}
      className={`card card-back card-${size}${onClick && !disabled ? ' is-interactive' : ''}`}>
      <span className="card-inner card-inner-back"><BackArt /></span>
    </Tag>
  );
}

interface FlipProps {
  card: Card;
  index: number;
  flipped: boolean;
  delay?: number;
  onFlip: (index: number) => void;
}

export function FlipCard({ card, index, flipped, delay, onFlip }: FlipProps) {
  return (
    <button type="button" className={`card-flip-slot card-lg ${flipped ? 'is-flipped' : 'is-interactive'}${delay === undefined ? '' : ' anim-deal'}`}
      style={style(delay)} data-cao-flip={index} disabled={flipped} onClick={() => onFlip(index)}
      aria-label={flipped ? `${RANK_LABEL[card.r]} ${SUIT_NAME[card.s]}` : `Lật lá thứ ${index + 1}`}>
      <span className="card-flip-rotor">
        <span className="card-flip-face card-flip-back card-back"><BackArt /></span>
        <span className={`card-flip-face card-flip-front is-${SUIT_COLOR[card.s]}`}><FaceArt card={card} /></span>
      </span>
    </button>
  );
}
