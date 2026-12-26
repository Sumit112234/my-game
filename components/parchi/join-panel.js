'use client'

import { useEffect, useState } from 'react'
import { UserPlus } from 'lucide-react'

export default function JoinPanel({ viewer, defaultName, pending, onJoin }) {
  const [name, setName] = useState(defaultName || '')

  useEffect(() => {
    if (defaultName) setName((current) => current || defaultName)
  }, [defaultName])

  const openSeats = viewer.maxPlayers - viewer.players.length
  const seatNumber = viewer.players.length + 1

  function submit(event) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || pending === 'join') return
    onJoin(trimmed)
  }

  return (
    <section className="mx-auto max-w-lg">
      <form onSubmit={submit} className="lobby-panel rounded-2xl border p-6 sm:p-8" aria-labelledby="parchi-join-title">
        <span className="grid size-12 place-items-center rounded-xl bg-neon-pink/10 text-neon-pink">
          <UserPlus className="size-6" aria-hidden="true" />
        </span>
        <h1 id="parchi-join-title" className="mt-5 font-display text-2xl font-black">
          Take seat {seatNumber}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-white/50">
          {viewer.players.length} of {viewer.maxPlayers} seats taken. Enter your name to join room{' '}
          <span className="font-mono tracking-[0.16em] text-neon-pink">{viewer.roomId}</span>.
        </p>

        <label htmlFor="parchi-join-name" className="mb-2 mt-6 block font-mono text-[10px] tracking-[0.18em] text-white/55">
          YOUR PLAYER NAME
        </label>
        <input
          id="parchi-join-name"
          value={name}
          maxLength={20}
          onChange={(event) => setName(event.target.value)}
          placeholder="e.g. ChitChampion"
          autoComplete="nickname"
          className="chess-input w-full rounded-xl px-4 py-3 text-base"
        />

        <button type="submit" disabled={!name.trim() || pending === 'join'} className="parchi-btn-pass mt-5 w-full justify-center py-3.5">
          <UserPlus className="size-4" aria-hidden="true" />
          {pending === 'join' ? 'TAKING YOUR SEAT…' : `TAKE SEAT ${seatNumber}`}
        </button>
        <p className="mt-3 font-mono text-[10px] tracking-[0.14em] text-white/35">
          {openSeats} OPEN {openSeats === 1 ? 'SEAT' : 'SEATS'} · THE ROUND STARTS ONCE ALL FOUR ARE IN
        </p>
      </form>
    </section>
  )
}
