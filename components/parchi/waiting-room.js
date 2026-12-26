'use client'

import { Check, Copy, Link2, Play } from 'lucide-react'
import PlayerSeat from './player-seat'
import ThemePicker from './theme-picker'
import RulesCard from './rules-card'

export default function WaitingRoom({ viewer, you, isHost, pending, copied, onCopy, onStart, onThemeSelect, onKick }) {
  const seats = Array.from({ length: viewer.maxPlayers }, (_, index) => viewer.players.find((player) => player.seat === index))
  const filled = viewer.players.length
  const hostName = viewer.players.find((player) => player.isHost)?.name || 'the host'
  const ready = filled === viewer.maxPlayers

  return (
    <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="glass rounded-2xl border border-neon-pink/25 p-5 sm:p-7">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] tracking-[0.22em] text-neon-pink/80">WAITING ROOM</p>
            <h1 className="mt-2 text-balance font-display text-2xl font-black tracking-tight sm:text-3xl">
              {ready ? 'All four seats are full' : 'Seats are filling up'}
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-white/50">
              {ready
                ? isHost
                  ? 'Pick the theme, then start the round. You pass first.'
                  : `Waiting for ${hostName} to start the round.`
                : `${filled} of ${viewer.maxPlayers} players seated. Share the room code with three friends to fill the table.`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 font-display text-lg font-black tracking-[0.24em] text-white">
              {viewer.roomId}
            </span>
            <button
              type="button"
              onClick={() => onCopy('code')}
              className="parchi-icon-btn"
              aria-label={copied === 'code' ? 'Room code copied' : 'Copy room code'}
            >
              {copied === 'code' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </header>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {seats.map((player, index) =>
            player ? (
              <PlayerSeat
                key={player.id}
                player={player}
                row
                isYou={player.id === you?.id}
                status="waiting"
                onKick={isHost && player.id !== you?.id ? onKick : undefined}
                kicking={pending === 'kick'}
              />
            ) : (
              <div key={`open-${index}`} className="parchi-seat parchi-seat-row parchi-seat-empty">
                <span className="parchi-avatar parchi-avatar-empty" aria-hidden="true">
                  +
                </span>
                <span className="seat-body">
                  <span className="seat-name-line">
                    <span className="seat-name empty-name">Open seat</span>
                  </span>
                  <span className="seat-meta">
                    <span>SEAT {index + 1}</span>
                    <span>WAITING FOR A PLAYER</span>
                  </span>
                </span>
              </div>
            ),
          )}
        </div>

        <div className="mt-6 flex flex-col gap-3 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {isHost ? (
              <p className="text-sm leading-relaxed text-white/50">
                {ready ? 'Everyone is here. Deal the chits when you are ready.' : `Invite ${viewer.maxPlayers - filled} more ${viewer.maxPlayers - filled === 1 ? 'player' : 'players'} to unlock the deal.`}
              </p>
            ) : (
              <p className="text-sm leading-relaxed text-white/50" role="status">
                {ready ? `Waiting for ${hostName} to start the round…` : `${hostName} is hosting. The round unlocks at four players.`}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <button type="button" onClick={() => onCopy('link')} className="parchi-btn-ghost justify-center px-5 py-3">
              {copied === 'link' ? <Check className="size-4" aria-hidden="true" /> : <Link2 className="size-4" aria-hidden="true" />}
              {copied === 'link' ? 'LINK COPIED' : 'COPY INVITE LINK'}
            </button>
            {isHost && (
              <button
                type="button"
                onClick={onStart}
                disabled={!ready || pending === 'start'}
                className="parchi-btn-pass justify-center px-6 py-3"
              >
                <Play className="size-4" aria-hidden="true" />
                {pending === 'start' ? 'DEALING…' : ready ? 'DEAL THE CHITS' : `NEED ${viewer.maxPlayers - filled} MORE`}
              </button>
            )}
          </div>
        </div>
      </div>

      <aside className="flex flex-col gap-5">
        <ThemePicker theme={viewer.theme} isHost={isHost} status="waiting" pending={pending} onSelect={onThemeSelect} />
        <RulesCard />
      </aside>
    </section>
  )
}
