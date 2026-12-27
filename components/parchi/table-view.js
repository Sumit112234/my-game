'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Eye, RotateCcw, Trophy } from 'lucide-react'
import { CATEGORY_COLORS, CHIT_CATEGORY_CLASSES, winningCategory } from '@/lib/parchi/client'
import { playParchiSound, unlockParchiAudio } from '@/lib/parchi/sound'
import ChitCard from './chit-card'
import PlayerSeat from './player-seat'
import ActivityFeed from './activity-feed'
import RulesCard from './rules-card'
import DealIntro from './deal-intro'

const INTRO_KEY_PREFIX = 'parchiDealShown:'
const COMPACT_QUERY = '(max-width: 639px)'

function introWasShown(roomId, key) {
  try {
    return sessionStorage.getItem(INTRO_KEY_PREFIX + roomId) === key
  } catch {
    return false
  }
}

function markIntroShown(roomId, key) {
  try {
    sessionStorage.setItem(INTRO_KEY_PREFIX + roomId, key)
  } catch {}
}

export default function TableView({ viewer, you, isHost, pending, onPass, onWin, onRematch, onShowResult, onNotice }) {
  const [selectedId, setSelectedId] = useState(null)
  const [compactScreen, setCompactScreen] = useState(false)
  const [intro, setIntro] = useState(null)
  const [fly, setFly] = useState(null)
  const [catchId, setCatchId] = useState(null)
  const [shaking, setShaking] = useState(false)
  const tableRef = useRef(null)
  const handRef = useRef(null)
  const flyTimers = useRef([])
  const lastMoveIdRef = useRef(viewer.lastMove?.id ?? null)
  const rejectRef = useRef({ id: null, primed: false })
  const introShownRef = useRef(null)
  const introActiveRef = useRef(false)

  const finished = viewer.status === 'finished'
  const cards = you?.hand || []
  const lockedId = you?.lockedChitId || null
  const handKey = cards.map((chit) => chit.id).join(',')
  const isMyTurn = Boolean(you?.canPass)
  const selected = cards.find((chit) => chit.id === selectedId && chit.id !== lockedId) || null
  const winningCat = winningCategory(cards)
  const hasWinningHand = winningCat !== null && !finished
  const introActive = Boolean(intro)
  introActiveRef.current = introActive

  const introKey = viewer.status === 'active' && viewer.startedAt ? `${viewer.round}:${viewer.startedAt}` : null

  useEffect(() => {
    setSelectedId(null)
  }, [handKey])

  // On phones a tap on a chit passes it straight away, so the hand needs to know the layout.
  useEffect(() => {
    const query = window.matchMedia?.(COMPACT_QUERY)
    if (!query) return undefined
    const sync = () => setCompactScreen(query.matches)
    sync()
    query.addEventListener?.('change', sync)
    return () => query.removeEventListener?.('change', sync)
  }, [])

  // Shuffle + deal opener: once per round per browser tab, skipped for reduced motion.
  useEffect(() => {
    if (!introKey) {
      introShownRef.current = null
      return
    }
    if (introShownRef.current === introKey) return
    introShownRef.current = introKey
    if (introWasShown(viewer.roomId, introKey)) return
    markIntroShown(viewer.roomId, introKey)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    setIntro({ key: introKey })
  }, [introKey, viewer.roomId])

  const stopFlyTimers = () => {
    for (const timer of flyTimers.current) clearTimeout(timer)
    flyTimers.current = []
  }

  // A chit changed hands: fly it across the table and play the matching sound.
  useEffect(() => {
    const move = viewer.lastMove
    const previous = lastMoveIdRef.current
    lastMoveIdRef.current = move?.id ?? null
    if (!move || previous === move.id || introActiveRef.current) return

    unlockParchiAudio()
    const incoming = move.toId === you?.id
    if (incoming) {
      playParchiSound('receive')
      try {
        navigator.vibrate?.(35)
      } catch {}
    } else {
      playParchiSound('pass')
    }

    const table = tableRef.current
    if (!table) return
    // Anchors live in viewport coordinates and are clamped on screen, so the flying chit stays
    // visible on phones even when the seats have scrolled above the hand.
    const clamp = (value, min, max) => Math.min(Math.max(value, min), max)
    const anchorOf = (playerId) => {
      let rect = null
      let y = 0
      if (playerId === you?.id) {
        const hand = handRef.current
        if (!hand) return null
        rect = hand.getBoundingClientRect()
        y = rect.top + 34
      } else {
        const seat = table.querySelector(`[data-seat-id="${playerId}"]`)
        if (!seat) return null
        rect = seat.getBoundingClientRect()
        y = rect.top + rect.height / 2
      }
      return {
        x: clamp(rect.left + rect.width / 2, 34, window.innerWidth - 34),
        y: clamp(y, 40, window.innerHeight - 40),
      }
    }
    const from = anchorOf(move.fromId)
    const to = anchorOf(move.toId)
    if (!from || !to) return

    stopFlyTimers()
    setFly({
      key: move.id,
      label: move.label,
      category: move.category,
      x0: from.x,
      y0: from.y,
      xm: (from.x + to.x) / 2,
      ym: Math.max(Math.min(from.y, to.y) - 46, 22),
      x1: to.x,
      y1: to.y,
    })
    setCatchId(move.toId)
    flyTimers.current.push(setTimeout(() => setCatchId(null), 760))
    flyTimers.current.push(setTimeout(() => setFly((current) => (current?.key === move.id ? null : current)), 700))
  }, [viewer.lastMove, you?.id])

  useEffect(() => () => stopFlyTimers(), [])

  // A rejected "I WON!" buzzes and shakes the hand that made the false call.
  const latestReject = useMemo(() => {
    const events = viewer.events || []
    for (let index = events.length - 1; index >= 0; index -= 1) {
      if (events[index].type === 'claim_rejected') return events[index]
    }
    return null
  }, [viewer.events])

  useEffect(() => {
    const id = latestReject?.id ?? null
    if (!rejectRef.current.primed) {
      rejectRef.current = { id, primed: true }
      return undefined
    }
    if (id === rejectRef.current.id) return undefined
    rejectRef.current.id = id
    if (!id) return undefined

    playParchiSound('reject')
    if (latestReject.name !== you?.name) return undefined
    setShaking(true)
    const timer = setTimeout(() => setShaking(false), 540)
    return () => clearTimeout(timer)
  }, [latestReject, you?.name])

  const bySeat = (seat) => viewer.players.find((player) => player.seat === seat) || null
  const right = you ? bySeat((you.seat + 1) % 4) : bySeat(1)
  const top = you ? bySeat((you.seat + 2) % 4) : bySeat(0)
  const left = you ? bySeat((you.seat + 3) % 4) : bySeat(3)
  const bottom = you ? bySeat(you.seat) : bySeat(2)

  const turnPlayer = viewer.turn ? viewer.players.find((player) => player.id === viewer.turn.playerId) : null
  const nextPlayer = viewer.turn ? bySeat((viewer.turn.seat + 1) % 4) : null
  const turnOffline = turnPlayer && !turnPlayer.online

  function handleSelect(chitId) {
    if (!you) return
    if (chitId === lockedId) {
      onNotice('info', 'You just received that chit — it is locked for this turn. Pass a different one.')
      return
    }
    if (compactScreen) {
      if (finished || introActive || pending === 'pass') return
      if (!isMyTurn) {
        onNotice('info', `Hold on — it is ${turnPlayer?.name || 'another player'}'s turn.`)
        return
      }
      unlockParchiAudio()
      setSelectedId(null)
      onPass(chitId)
      return
    }
    const next = selectedId === chitId ? null : chitId
    if (next) {
      unlockParchiAudio()
      playParchiSound('select')
    }
    setSelectedId(next)
  }

  let kicker
  let headline
  let subline
  if (finished) {
    kicker = 'ROUND COMPLETE'
    headline = viewer.winner?.name || 'Round over'
    subline = viewer.winner?.label
      ? `Four ${viewer.winner.label} chits · +${viewer.winner.points ?? 0} pts`
      : 'Round complete'
  } else if (isMyTurn) {
    kicker = 'YOUR TURN'
    headline = 'Pass a chit'
    subline = `Send it to ${right?.name || 'the next player'}`
  } else if (you) {
    kicker = 'TURN'
    headline = turnPlayer?.name || 'Waiting'
    subline = turnOffline ? 'Offline — the round waits for them' : 'is choosing a chit'
  } else {
    kicker = 'SPECTATING'
    headline = turnPlayer ? `${turnPlayer.name}'s turn` : 'Round in progress'
    subline = 'Hands stay private'
  }

  let banner
  if (finished) {
    banner = `Round ${viewer.round} complete — ${viewer.winner?.name} wins with four ${viewer.winner?.label} chits (+${
      viewer.winner?.points ?? 0
    } pts)`
  } else if (isMyTurn) {
    banner = compactScreen
      ? `Your turn — tap a chit to pass it to ${right?.name}`
      : `Your turn — pass one chit to ${right?.name}, the seat on your right`
  } else if (you) {
    banner = turnOffline
      ? `${turnPlayer.name} went offline. The round pauses until they reconnect.`
      : `${turnPlayer?.name} is choosing a chit — ${nextPlayer?.name} will receive it`
  } else {
    banner = `Spectating round ${viewer.round} — ${turnPlayer?.name} is choosing a chit`
  }

  let hint
  if (finished) {
    hint = viewer.winner?.id === you?.id ? 'You took this round. Stay for the rematch?' : 'Keep an eye on the table for the next round.'
  } else if (isMyTurn && selected) {
    hint = `Ready to send ${selected.label} to ${right?.name}.`
  } else if (isMyTurn && lockedId) {
    hint = 'The chit that just arrived is locked. Pick one of your other chits to pass.'
  } else if (isMyTurn) {
    hint = `Pick one chit from your hand and pass it to ${right?.name}.`
  } else if (you) {
    hint = `Hold tight — ${turnPlayer?.name} is choosing. Your hand stays as it is until a chit arrives.`
  } else {
    hint = 'You are watching this round from the rail. Ask the host for a seat at the next table.'
  }

  let tapHint
  if (finished) {
    tapHint = viewer.winner?.id === you?.id ? 'You took this round. Stay for the rematch?' : 'Keep an eye on the table for the next round.'
  } else if (isMyTurn) {
    tapHint = lockedId
      ? 'The chit that just arrived is locked — tap any other chit to pass it.'
      : `Tap a chit to send it straight to ${right?.name}.`
  } else if (you) {
    tapHint = `Hold tight — ${turnPlayer?.name} is choosing.`
  } else {
    tapHint = 'You are watching this round from the rail.'
  }

  const catchClass = (player) => (player && catchId === player.id ? 'parchi-pos-catch' : '')

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-4">
        <p className={`parchi-banner ${isMyTurn ? 'parchi-banner-you' : ''}`} role="status" aria-live="polite">
          {banner}
        </p>

        <div ref={tableRef} className="parchi-table glass rounded-3xl border border-ink/10 p-4 sm:p-6">
          <div className={`parchi-pos parchi-pos-left ${catchClass(left)}`} data-seat-id={left?.id}>
            {left && <PlayerSeat player={left} isYou={you?.id === left.id} status={viewer.status} />}
          </div>
          <div className={`parchi-pos parchi-pos-top ${catchClass(top)}`} data-seat-id={top?.id}>
            {top && <PlayerSeat player={top} isYou={you?.id === top.id} status={viewer.status} />}
          </div>
          <div className={`parchi-pos parchi-pos-right ${catchClass(right)}`} data-seat-id={right?.id}>
            {right && <PlayerSeat player={right} isYou={you?.id === right.id} status={viewer.status} />}
          </div>
          <div className="parchi-pos parchi-pos-center">
            <div className={`parchi-medallion ${isMyTurn ? 'parchi-medallion-you' : ''} ${finished ? 'parchi-medallion-done' : ''}`}>
              <span className="parchi-medallion-kicker">{kicker}</span>
              <span className="parchi-medallion-name">{headline}</span>
              <span className="parchi-medallion-sub">{subline}</span>
            </div>
            {viewer.lastMove && !finished && (
              <p className="parchi-lastmove">
                <span style={{ color: CATEGORY_COLORS[viewer.lastMove.category] }}>{viewer.lastMove.label}</span>
                <span>
                  {viewer.lastMove.fromName} → {viewer.lastMove.toName}
                </span>
              </p>
            )}
          </div>
          {!you && (
            <div className={`parchi-pos parchi-pos-bottom ${catchClass(bottom)}`} data-seat-id={bottom?.id}>
              {bottom && <PlayerSeat player={bottom} isYou={false} status={viewer.status} />}
            </div>
          )}
        </div>

        {you ? (
          <section
            ref={handRef}
            className={`glass rounded-3xl border border-ink/10 p-4 sm:p-6 ${shaking ? 'parchi-hand-shake' : ''} ${
              catchId === you.id ? 'parchi-hand-catch' : ''
            }`}
            aria-label="Your hand"
          >
            <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] tracking-[0.2em] text-ink/45">
                  YOUR HAND · {cards.length} {cards.length === 1 ? 'CHIT' : 'CHITS'}
                </p>
                <h2 className="mt-1 font-display text-lg font-bold">
                  {finished
                    ? 'Round complete'
                    : hasWinningHand
                      ? 'Four of a kind — claim the win!'
                      : lockedId
                        ? compactScreen && isMyTurn
                          ? 'Tap another chit to pass'
                          : 'One chit just arrived — it is locked this turn'
                        : isMyTurn
                          ? compactScreen
                            ? 'Tap a chit to pass'
                            : 'Pick a chit to pass'
                          : 'Keep an eye on your set'}
                </h2>
              </div>
              {hasWinningHand && <span className="parchi-ready-chip">FOUR OF A KIND — CALL IT!</span>}
            </header>

            <div className="parchi-hand">
              {cards.map((chit) => (
                <ChitCard
                  key={chit.id}
                  chit={chit}
                  locked={chit.id === lockedId}
                  selected={selected?.id === chit.id}
                  entering={chit.id === lockedId}
                  winning={hasWinningHand && chit.category === winningCat}
                  odd={hasWinningHand && chit.category !== winningCat}
                  tapReady={compactScreen && isMyTurn && !finished && !introActive && chit.id !== lockedId}
                  onSelect={handleSelect}
                />
              ))}
            </div>

            <div className="mt-5 border-t border-ink/10 pt-4">
              <p className="mb-3 text-sm leading-relaxed text-ink/50 sm:hidden">{tapHint}</p>
              <div className="parchi-actions">
                <p className="hidden max-w-md text-sm leading-relaxed text-ink/50 sm:block">{hint}</p>
                <div className="parchi-actions-buttons">
                  {finished ? (
                    <>
                      <button type="button" onClick={onShowResult} className="parchi-btn-ghost justify-center px-5 py-3.5 sm:py-3">
                        <Eye className="size-4" aria-hidden="true" /> VIEW RESULT
                      </button>
                      {isHost && (
                        <button
                          type="button"
                          onClick={onRematch}
                          disabled={pending === 'rematch'}
                          className="parchi-btn-pass justify-center px-6 py-3.5 sm:py-3"
                        >
                          <RotateCcw className="size-4" aria-hidden="true" />
                          {pending === 'rematch' ? 'DEALING…' : 'PLAY AGAIN'}
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={onWin}
                        disabled={pending === 'win' || introActive}
                        className={`parchi-btn-won justify-center px-4 py-3.5 sm:px-5 sm:py-3 ${
                          hasWinningHand ? 'parchi-btn-won-armed' : ''
                        }`}
                      >
                        <Trophy className="size-4" aria-hidden="true" />
                        {pending === 'win' ? 'CHECKING…' : 'I WON!'}
                      </button>
                      <button
                        type="button"
                        onClick={() => selected && onPass(selected.id)}
                        disabled={!isMyTurn || !selected || pending === 'pass' || introActive}
                        className="parchi-pass-btn parchi-btn-pass justify-center px-4 py-3.5 sm:px-6 sm:py-3"
                      >
                        {pending === 'pass' ? 'PASSING…' : 'PASS CHIT →'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-ink/[0.03] px-5 py-4">
            <p className="flex items-center gap-2 text-sm text-ink/50">
              <Eye className="size-4 text-info" aria-hidden="true" />
              You are spectating. Player hands stay hidden until you take a seat.
            </p>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <ActivityFeed events={viewer.events} />
        <RulesCard />
      </aside>

      <div className="parchi-fx-layer" aria-hidden="true">
        {fly && (
          <div
            key={fly.key}
            className={`parchi-fly ${CHIT_CATEGORY_CLASSES[fly.category] || CHIT_CATEGORY_CLASSES[0]}`}
            style={{
              '--fx-x0': `${fly.x0}px`,
              '--fx-y0': `${fly.y0}px`,
              '--fx-xm': `${fly.xm}px`,
              '--fx-ym': `${fly.ym}px`,
              '--fx-x1': `${fly.x1}px`,
              '--fx-y1': `${fly.y1}px`,
            }}
          >
            <span>{fly.label}</span>
          </div>
        )}
      </div>

      {intro && (
        <DealIntro
          key={intro.key}
          round={viewer.round}
          themeName={viewer.theme?.name}
          players={viewer.players}
          youSeat={you?.seat ?? null}
          yourTurn={Boolean(you?.canPass)}
          rightName={right?.name || ''}
          onDone={() => {
            setIntro(null)
            if (you?.canPass) setTimeout(() => playParchiSound('turn'), 120)
          }}
        />
      )}
    </section>
  )
}
