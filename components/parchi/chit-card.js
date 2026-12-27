'use client'

import { Lock } from 'lucide-react'
import { CHIT_CATEGORY_CLASSES, categoryLetter, categoryPoints } from '@/lib/parchi/client'

export default function ChitCard({
  chit,
  locked = false,
  selected = false,
  entering = false,
  winning = false,
  odd = false,
  tapReady = false,
  onSelect,
}) {
  const points = chit.points ?? categoryPoints(chit.category)

  return (
    <button
      type="button"
      onClick={() => onSelect?.(chit.id)}
      aria-pressed={tapReady ? undefined : selected}
      aria-label={
        locked
          ? `${chit.label} chit worth ${points} points, just received, locked for this turn${winning ? ', part of your winning set' : ''}`
          : `${chit.label} chit worth ${points} points${selected ? ', selected' : ''}${tapReady ? ', tap to pass' : ''}${
              winning ? ', part of your winning set' : ''
            }`
      }
      className={`chit ${CHIT_CATEGORY_CLASSES[chit.category] || CHIT_CATEGORY_CLASSES[0]} ${
        locked ? 'chit-locked' : ''
      } ${selected ? 'chit-selected' : ''} ${entering ? 'chit-enter' : ''} ${winning ? 'chit-winning' : ''} ${
        odd ? 'chit-odd' : ''
      } ${tapReady ? 'chit-tap-ready' : ''}`}
    >
      <span className="chit-top">
        <span className="chit-badge">CAT {categoryLetter(chit.category)}</span>
        {locked && (
          <span className="chit-lock">
            <Lock className="size-3.5" aria-hidden="true" />
          </span>
        )}
      </span>
      <span className="chit-label">{chit.label}</span>
      <span className="chit-stub">
        <span>{locked ? 'JUST IN · LOCKED' : tapReady ? 'TAP TO PASS' : 'FULL SET PAYS'}</span>
        <span className="chit-pts">{points} PTS</span>
      </span>
    </button>
  )
}
