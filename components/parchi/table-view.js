'use client'

import { useEffect, useState } from 'react'
import { Eye, RotateCcw, Trophy } from 'lucide-react'
import { CATEGORY_COLORS } from '@/lib/parchi/client'
import ChitCard from './chit-card'
import PlayerSeat from './player-seat'
import ActivityFeed from './activity-feed'
import RulesCard from './rules-card'

export default function TableView({ viewer, you, isHost, pending, onPass, onWin, onRematch, onShowResult, onNotice }) {
  const [selectedId, setSelectedId] = useState(null)

  const finished = viewer.status === 'finished'
  const cards = you?.hand || []
  const lockedId = you?.lockedChitId || null
  const handKey = cards.map((chit) => chit.id).join(',')
  const isMyTurn = Boolean(you?.canPass)
  const selected = cards.find((chit) => chit.id === selectedId && chit.id !== lockedId) || null
  const winningHand = cards.length === 4 && cards.every((chit) => chit.category === cards[0].category)

  useEffect(() => {
    setSelectedId(null)
  }, [handKey])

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
    setSelectedId((current) => (current === chitId ? null : chitId))
  }

  let kicker
  let headline
  let subline
  if (finished) {
    kicker = 'ROUND COMPLETE'
    headline = viewer.winner?.name || 'Round over'
    subline = viewer.winner?.label ? `Four ${viewer.winner.label} chits collected` : 'Round complete'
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
    banner = `Round ${viewer.round} complete — ${viewer.winner?.name} wins with four ${viewer.winner?.label} chits`
  } else if (isMyTurn) {
    banner = `Your turn — pass one chit to ${right?.name}, the seat on your right`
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

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-4">
        <p className={`parchi-banner ${isMyTurn ? 'parchi-banner-you' : ''}`} role="status" aria-live="polite">
          {banner}
        </p>

        <div className="parchi-table glass rounded-3xl border border-white/10 p-4 sm:p-6">
          <div className="parchi-pos parchi-pos-left">
            {left && <PlayerSeat player={left} isYou={you?.id === left.id} status={viewer.status} />}
          </div>
          <div className="parchi-pos parchi-pos-top">
            {top && <PlayerSeat player={top} isYou={you?.id === top.id} status={viewer.status} />}
          </div>
          <div className="parchi-pos parchi-pos-right">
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
            <div className="parchi-pos parchi-pos-bottom">
              {bottom && <PlayerSeat player={bottom} isYou={false} status={viewer.status} />}
            </div>
          )}
        </div>

        {you ? (
          <section className="glass rounded-3xl border border-white/10 p-4 sm:p-6" aria-label="Your hand">
            <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] tracking-[0.2em] text-white/45">
                  YOUR HAND · {cards.length} {cards.length === 1 ? 'CHIT' : 'CHITS'}
                </p>
                <h2 className="mt-1 font-display text-lg font-bold">
                  {finished
                    ? 'Round complete'
                    : lockedId
                      ? 'One chit just arrived — it is locked this turn'
                      : isMyTurn
                        ? 'Pick a chit to pass'
                        : 'Keep an eye on your set'}
                </h2>
              </div>
              {winningHand && !finished && <span className="parchi-ready-chip">FOUR OF A KIND — CALL IT!</span>}
            </header>

            <div className="parchi-hand">
              {cards.map((chit) => (
                <ChitCard
                  key={chit.id}
                  chit={chit}
                  locked={chit.id === lockedId}
                  selected={selected?.id === chit.id}
                  entering={chit.id === lockedId}
                  onSelect={handleSelect}
                />
              ))}
            </div>

            {finished ? (
              <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm leading-relaxed text-white/50">{hint}</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button type="button" onClick={onShowResult} className="parchi-btn-ghost justify-center px-5 py-3">
                    <Eye className="size-4" aria-hidden="true" /> VIEW RESULT
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={onRematch}
                      disabled={pending === 'rematch'}
                      className="parchi-btn-pass justify-center px-6 py-3"
                    >
                      <RotateCcw className="size-4" aria-hidden="true" />
                      {pending === 'rematch' ? 'DEALING…' : 'PLAY AGAIN'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-3 border-t border-white/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="max-w-md text-sm leading-relaxed text-white/50">{hint}</p>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={onWin}
                    disabled={pending === 'win'}
                    className={`parchi-btn-won justify-center px-5 py-3 ${winningHand ? 'parchi-btn-won-armed' : ''}`}
                  >
                    <Trophy className="size-4" aria-hidden="true" />
                    {pending === 'win' ? 'CHECKING…' : 'I WON!'}
                  </button>
                  <button
                    type="button"
                    onClick={() => selected && onPass(selected.id)}
                    disabled={!isMyTurn || !selected || pending === 'pass'}
                    className="parchi-btn-pass justify-center px-6 py-3"
                  >
                    {pending === 'pass' ? 'PASSING…' : 'PASS CHIT →'}
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4">
            <p className="flex items-center gap-2 text-sm text-white/50">
              <Eye className="size-4 text-neon-blue" aria-hidden="true" />
              You are spectating. Player hands stay hidden until you take a seat.
            </p>
          </div>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <ActivityFeed events={viewer.events} />
        <RulesCard />
      </aside>
    </section>
  )
}
