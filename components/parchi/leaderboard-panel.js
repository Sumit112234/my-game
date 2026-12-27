'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { Crown, Trophy } from 'lucide-react'
import { loadIdentity, parchiRequest, readSharedState, SEAT_COLORS } from '@/lib/parchi/client'

const fetcher = (url) => parchiRequest(url, { state: readSharedState() }).then((result) => result.data)

function formatLastPlayed(timestamp) {
  if (!timestamp) return null
  try {
    return new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  } catch {
    return null
  }
}

export default function LeaderboardPanel() {
  const [playerId, setPlayerId] = useState(null)

  useEffect(() => {
    const identity = loadIdentity()
    setPlayerId(identity?.playerId || null)
  }, [])

  const url = playerId
    ? `/api/parchi/leaderboard?playerId=${encodeURIComponent(playerId)}`
    : '/api/parchi/leaderboard'
  const { data, error } = useSWR(url, fetcher, { refreshInterval: 15000, revalidateOnFocus: true })
  const players = Array.isArray(data?.players) ? data.players : []

  return (
    <section className="glass rounded-2xl border border-accent/20 p-5 sm:p-6" aria-labelledby="parchi-leaderboard-title">
      <header className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl border border-gold/25 bg-gold/10 text-gold">
          <Trophy className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="parchi-leaderboard-title" className="font-display text-sm font-black tracking-[0.18em]">
            PARCHI LEADERBOARD
          </h2>
          <p className="font-mono text-[10px] tracking-[0.14em] text-ink/40">
            {players.length > 0 ? `${players.length} ${players.length === 1 ? 'PLAYER' : 'PLAYERS'} RANKED` : 'NO ROUNDS FINISHED YET'}
          </p>
        </div>
      </header>

      {error && !data && <p className="mt-5 font-mono text-[10px] tracking-[0.14em] text-ink/35">LEADERBOARD UNAVAILABLE — TRY AGAIN SOON</p>}

      {!error && data && players.length === 0 && (
        <p className="mt-5 rounded-xl border border-dashed border-ink/10 px-4 py-5 text-sm leading-relaxed text-ink/45">
          No rounds finished yet. Win a full category set to put the first name on the board — sets are worth 100, 200, 300 or 400 points.
        </p>
      )}

      {players.length > 0 && (
        <ol className="mt-4 space-y-1.5">
          {players.slice(0, 10).map((player, index) => {
            const rank = index + 1
            const isMe = player.id === playerId
            const color = SEAT_COLORS[index % SEAT_COLORS.length]
            const lastPlayed = formatLastPlayed(player.lastPlayedAt)
            return (
              <li
                key={player.id}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${isMe ? 'bg-ink/[0.07] ring-1 ring-ink/10' : 'bg-ink/[0.02]'}`}
              >
                <span className="flex w-6 shrink-0 items-center justify-center font-mono text-xs text-ink/45">
                  {rank === 1 ? <Crown className="size-4 text-gold" aria-label="Rank 1" /> : `#${rank}`}
                </span>
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-full font-display text-sm font-black text-on-solid"
                  style={{ background: color, boxShadow: `0 0 14px color-mix(in srgb, ${color} 28%, transparent)` }}
                  aria-hidden="true"
                >
                  {player.name.trim().charAt(0).toUpperCase() || '?'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-sm font-bold">
                    {player.name}
                    {isMe && <span className="seat-tag seat-tag-you ml-2 align-middle">YOU</span>}
                  </p>
                  <p className="font-mono text-[10px] tracking-[0.1em] text-ink/40">
                    {player.wins} {player.wins === 1 ? 'WIN' : 'WINS'} · {player.gamesPlayed} {player.gamesPlayed === 1 ? 'GAME' : 'GAMES'} · {Math.round(player.winRate)}% win rate
                    {lastPlayed ? ` · ${lastPlayed.toUpperCase()}` : ''}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-lg font-black leading-none text-gold">{player.points}</p>
                  <p className="mt-1 font-mono text-[9px] tracking-[0.16em] text-ink/35">PTS</p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
