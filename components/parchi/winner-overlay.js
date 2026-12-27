'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { RotateCcw, Trophy } from 'lucide-react'
import { CATEGORY_COLORS, CHIT_CATEGORY_CLASSES, WIN_CHIT_COUNT, categoryPoints } from '@/lib/parchi/client'
import { playParchiSound, unlockParchiAudio } from '@/lib/parchi/sound'

const CONFETTI = Array.from({ length: 28 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  delay: `${((index * 7) % 13) * 0.16}s`,
  duration: `${2.4 + ((index * 3) % 5) * 0.35}s`,
  color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
  tilt: `${(index * 53) % 360}deg`,
}))

const WINNING_CHITS = Array.from({ length: WIN_CHIT_COUNT }, (_, index) => ({
  lift: ['0px', '-8px', '-8px', '0px'][index],
  tilt: ['-5deg', '-1deg', '2deg', '6deg'][index],
}))

export default function WinnerOverlay({ winner, you, theme, round, hostName, isHost, pending, onRematch, onDismiss }) {
  const primaryButtonRef = useRef(null)

  // Fanfare plays once when the overlay opens.
  useEffect(() => {
    unlockParchiAudio()
    playParchiSound('win')
    try {
      navigator.vibrate?.([60, 60, 120])
    } catch {}
  }, [])

  useEffect(() => {
    primaryButtonRef.current?.focus()
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onDismiss?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onDismiss])

  const youWon = you && winner && you.id === winner.id
  const winningCategory = winner?.category ?? 0
  const points = winner?.points ?? categoryPoints(winningCategory)

  return (
    <div className="parchi-overlay" role="dialog" aria-modal="true" aria-labelledby="parchi-winner-title">
      <div className="parchi-confetti" aria-hidden="true">
        {CONFETTI.map((piece, index) => (
          <span
            key={index}
            style={{
              left: piece.left,
              animationDelay: piece.delay,
              animationDuration: piece.duration,
              background: piece.color,
              '--tilt': piece.tilt,
            }}
          />
        ))}
      </div>

      <div className="parchi-winner-card glass">
        <span className="parchi-winner-icon" aria-hidden="true">
          <Trophy className="size-8" />
        </span>
        <p className="mt-5 font-mono text-[10px] tracking-[0.24em] text-ink/45">
          ROUND {round} · {theme?.name?.toUpperCase()}
        </p>
        <h2 id="parchi-winner-title" className="mt-3 font-display text-4xl font-black tracking-tight sm:text-5xl">
          <span className={youWon ? 'parchi-winner-you' : 'parchi-winner-name'}>{winner?.name}</span>
        </h2>
        <p className="mt-2 font-display text-sm font-bold uppercase tracking-[0.22em] text-ink/60">
          {youWon ? 'You take the round' : 'Takes the round'}
        </p>

        <div className="parchi-win-chits" aria-hidden="true">
          {WINNING_CHITS.map((slot, index) => (
            <span
              key={index}
              className={`parchi-win-chit ${CHIT_CATEGORY_CLASSES[winningCategory] || CHIT_CATEGORY_CLASSES[0]}`}
              style={{ '--lift': slot.lift, '--tilt': slot.tilt, animationDelay: `${0.35 + index * 0.1}s` }}
            >
              <small>{points} PTS</small>
              <strong>{winner?.label}</strong>
            </span>
          ))}
        </div>

        <p className="mx-auto mt-5 max-w-sm text-base leading-relaxed text-ink/60">
          {youWon ? 'You held four ' : 'All four '}
          <span style={{ color: CATEGORY_COLORS[winningCategory] }} className="font-semibold">
            {winner?.label}
          </span>
          {` chits — +${points} points added to your ${youWon ? '' : 'winner’s '}leaderboard score.`}
        </p>
        <p className="mx-auto mt-2 max-w-sm font-mono text-[10px] tracking-[0.14em] text-ink/40">
          {String(winner?.name || 'THE WINNER').toUpperCase()} PASSES THE FIRST CHIT NEXT ROUND
        </p>

        <div className="mt-8 flex flex-col items-stretch gap-3 sm:flex-row sm:justify-center">
          {isHost && onRematch && (
            <button
              ref={primaryButtonRef}
              type="button"
              onClick={onRematch}
              disabled={pending === 'rematch'}
              className="parchi-btn-pass justify-center px-6 py-3"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              {pending === 'rematch' ? 'DEALING…' : 'PLAY AGAIN'}
            </button>
          )}
          <button
            ref={isHost && onRematch ? undefined : primaryButtonRef}
            type="button"
            onClick={onDismiss}
            className="parchi-btn-ghost justify-center px-6 py-3"
          >
            VIEW TABLE
          </button>
          <Link href="/parchi" className="parchi-btn-ghost justify-center px-6 py-3">
            BACK TO LOBBY
          </Link>
        </div>
        {!isHost && (
          <p className="mt-4 font-mono text-[10px] tracking-[0.14em] text-ink/35">
            WAITING FOR {String(hostName || 'THE HOST').toUpperCase()} TO DEAL THE NEXT ROUND
          </p>
        )}
      </div>
    </div>
  )
}
