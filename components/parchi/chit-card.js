'use client'

import { Lock } from 'lucide-react'
import { CHIT_CATEGORY_CLASSES, categoryLetter } from '@/lib/parchi/client'

export default function ChitCard({ chit, locked = false, selected = false, entering = false, winning = false, odd = false, onSelect }) {
  const copy = Number(String(chit.id).split('-')[1]) || 1

  return (
    <button
      type="button"
      onClick={() => onSelect?.(chit.id)}
      aria-pressed={selected}
      aria-label={
        locked
          ? `${chit.label} chit, just received, locked for this turn${winning ? ', part of your winning four' : ''}`
          : `${chit.label} chit, copy ${copy}${selected ? ', selected' : ''}${winning ? ', part of your winning four' : ''}`
      }
      className={`chit ${CHIT_CATEGORY_CLASSES[chit.category] || CHIT_CATEGORY_CLASSES[0]} ${
        locked ? 'chit-locked' : ''
      } ${selected ? 'chit-selected' : ''} ${entering ? 'chit-enter' : ''} ${winning ? 'chit-winning' : ''} ${
        odd ? 'chit-odd' : ''
      }`}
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
        <span>{locked ? 'JUST IN · LOCKED' : `CHIT 0${copy}`}</span>
        <span className="chit-dots" aria-hidden="true">
          {[1, 2, 3, 4].map((dot) => (
            <i key={dot} className={dot <= copy ? 'on' : ''} />
          ))}
        </span>
      </span>
    </button>
  )
}
