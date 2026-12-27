'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SEAT_COLORS } from '@/lib/parchi/client'
import { playParchiSound, unlockParchiAudio } from '@/lib/parchi/sound'

const CHITS_PER_SEAT = 4
const SEATS = 4
const DEAL_START_MS = 700
const DEAL_STAGGER_MS = 58
const DEAL_LENGTH_MS = 520
const HOLD_MS = 420
const EXIT_MS = 300
const SLOTS = ['top', 'left', 'right', 'bottom']

// Full-screen "shuffle, then deal four chits to every seat" opener shown once per round.
// Everything plays locally on top of the live table and never blocks the other seats.
export default function DealIntro({ round, themeName, players, youSeat = null, yourTurn = false, rightName = '', onDone }) {
  const stageRef = useRef(null)
  const deckRef = useRef(null)
  const bucketRefs = useRef(new Map())
  const timersRef = useRef([])
  const doneRef = useRef(false)
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  // Freeze the roster at mount so polling updates never restart the animation.
  const [roster] = useState(() =>
    [...players].sort((a, b) => a.seat - b.seat).map((player) => ({ id: player.id, name: player.name, seat: player.seat })),
  )
  const [metrics, setMetrics] = useState(null)
  const [phase, setPhase] = useState('shuffle')
  const [landed, setLanded] = useState({})
  const [exiting, setExiting] = useState(false)

  const slots = useMemo(() => {
    const bySeat = (seat) => roster.find((player) => player.seat === seat) || null
    if (youSeat === null || youSeat === undefined) {
      return { bottom: bySeat(0), right: bySeat(1), top: bySeat(2), left: bySeat(3) }
    }
    return {
      bottom: bySeat(youSeat),
      right: bySeat((youSeat + 1) % SEATS),
      top: bySeat((youSeat + 2) % SEATS),
      left: bySeat((youSeat + 3) % SEATS),
    }
  }, [roster, youSeat])

  const finish = useCallback((immediate = false) => {
    if (doneRef.current) return
    doneRef.current = true
    for (const timer of timersRef.current) clearTimeout(timer)
    timersRef.current = []
    if (immediate) {
      onDoneRef.current?.()
      return
    }
    setExiting(true)
    timersRef.current.push(setTimeout(() => onDoneRef.current?.(), EXIT_MS))
  }, [])

  // Measure deck and bucket centres after the first paint so chits can fly between them.
  useEffect(() => {
    const stage = stageRef.current
    const deck = deckRef.current
    if (!stage || !deck) return
    const stageRect = stage.getBoundingClientRect()
    const deckRect = deck.getBoundingClientRect()
    const origin = {
      x: deckRect.left + deckRect.width / 2 - stageRect.left,
      y: deckRect.top + deckRect.height / 2 - stageRect.top,
    }
    const targets = {}
    for (const player of roster) {
      const node = bucketRefs.current.get(player.id)
      if (!node) continue
      const rect = node.getBoundingClientRect()
      targets[player.id] = {
        x: rect.left + rect.width / 2 - stageRect.left - origin.x,
        y: rect.top + rect.height / 2 - stageRect.top - origin.y,
      }
    }
    setMetrics({ origin, targets })
  }, [roster])

  useEffect(() => {
    if (!metrics) return undefined
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      finish(true)
      return undefined
    }
    const timers = timersRef.current
    const push = (fn, ms) => timers.push(setTimeout(fn, ms))
    unlockParchiAudio()
    push(() => playParchiSound('shuffle'), 30)
    push(() => setPhase('deal'), DEAL_START_MS)
    for (const player of roster) {
      for (let copy = 0; copy < CHITS_PER_SEAT; copy += 1) {
        const order = copy * SEATS + player.seat
        const departAt = DEAL_START_MS + order * DEAL_STAGGER_MS
        push(() => playParchiSound('deal'), departAt)
        push(
          () => setLanded((current) => ({ ...current, [player.id]: (current[player.id] || 0) + 1 })),
          departAt + DEAL_LENGTH_MS - 70,
        )
      }
    }
    const total = DEAL_START_MS + (CHITS_PER_SEAT * SEATS - 1) * DEAL_STAGGER_MS + DEAL_LENGTH_MS + HOLD_MS
    push(() => {
      setPhase('live')
      finish(false)
    }, total)
    return () => {
      for (const timer of timers) clearTimeout(timer)
      timersRef.current = []
    }
  }, [metrics, roster, finish])

  const landedCount = (id) => landed[id] || 0
  const allLanded = roster.length > 0 && roster.every((player) => landedCount(player.id) >= CHITS_PER_SEAT)

  return (
    <div
      className={`parchi-intro ${exiting ? 'parchi-intro-out' : ''}`}
      onClick={() => finish(false)}
      aria-hidden="true"
    >
      <div className="parchi-intro-head">
        <p className="parchi-intro-kicker">
          ROUND {round} · {String(themeName || 'PARCHI').toUpperCase()}
        </p>
        <p className="parchi-intro-title">
          {phase === 'shuffle' ? 'Shuffling the chits' : allLanded ? 'Table is live' : 'Dealing four chits each'}
        </p>
      </div>

      <div ref={stageRef} className={`parchi-intro-stage is-${phase}`}>
        {metrics &&
          roster.map((player) =>
            Array.from({ length: CHITS_PER_SEAT }, (_, copy) => {
              const target = metrics.targets[player.id]
              if (!target) return null
              const order = copy * SEATS + player.seat
              return (
                <span
                  key={`${player.id}-${copy}`}
                  className="parchi-intro-fly"
                  style={{
                    left: `${metrics.origin.x}px`,
                    top: `${metrics.origin.y}px`,
                    '--tx': `${target.x}px`,
                    '--ty': `${target.y}px`,
                    '--spin': `${(order % 5) * 9 - 18}deg`,
                    '--chit-color': SEAT_COLORS[player.seat] || SEAT_COLORS[0],
                    animationDelay: `${DEAL_START_MS + order * DEAL_STAGGER_MS}ms`,
                  }}
                />
              )
            }),
          )}

        {SLOTS.map((slot) => {
          const player = slots[slot]
          if (!player) return null
          const count = landedCount(player.id)
          return (
            <div
              key={slot}
              ref={(node) => {
                if (node) bucketRefs.current.set(player.id, node)
                else bucketRefs.current.delete(player.id)
              }}
              className={`parchi-intro-bucket parchi-intro-${slot} ${count > 0 ? 'is-filled' : ''} ${
                count >= CHITS_PER_SEAT ? 'is-complete' : ''
              }`}
              style={{ '--seat': SEAT_COLORS[player.seat] || SEAT_COLORS[0] }}
            >
              <span className="parchi-intro-avatar">{player.name.trim().charAt(0).toUpperCase() || '?'}</span>
              <span className="parchi-intro-name">{player.name}</span>
              <span className="parchi-intro-pile">
                {Array.from({ length: CHITS_PER_SEAT }, (_, index) => (
                  <i key={index} className={index < count ? 'on' : ''} />
                ))}
              </span>
            </div>
          )
        })}

        <div ref={deckRef} className={`parchi-intro-deck is-${phase}`}>
          <span />
          <span />
          <span />
        </div>
      </div>

      <p className="parchi-intro-foot">
        {allLanded ? (yourTurn ? 'Your turn — pass the first chit' : `Pass a chit to ${rightName || 'the next seat'}`) : 'Tap to skip'}
      </p>
    </div>
  )
}
