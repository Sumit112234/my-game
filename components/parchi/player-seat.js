'use client'

import { X } from 'lucide-react'
import { SEAT_COLORS } from '@/lib/parchi/client'

export default function PlayerSeat({ player, isYou, status, row = false, onKick, kicking = false, kickLabel }) {
  const initial = player.name.trim().charAt(0).toUpperCase() || '?'
  const seatColor = SEAT_COLORS[player.seat] || SEAT_COLORS[1]

  return (
    <div
      className={`parchi-seat ${row ? 'parchi-seat-row' : ''} ${player.isTurn ? 'parchi-seat-turn' : ''} ${
        player.online ? '' : 'parchi-seat-offline'
      }`}
      style={{ '--seat': seatColor, '--seat-soft': `color-mix(in srgb, ${seatColor} 22%, transparent)` }}
    >
      <span className="parchi-avatar" aria-hidden="true">
        {initial}
      </span>
      <span className="seat-body">
        <span className="seat-name-line">
          <span className="seat-name">{player.name}</span>
          {isYou && <span className="seat-tag seat-tag-you">YOU</span>}
          {player.isHost && <span className="seat-tag">HOST</span>}
        </span>
        <span className="seat-meta">
          <span className="seat-number">SEAT {player.seat + 1}</span>
          {status === 'waiting' ? (
            player.online ? (
              <span>{player.isHost ? 'ROOM OPEN' : 'READY'}</span>
            ) : (
              <span className="seat-offline-note">OFFLINE</span>
            )
          ) : (
            <>
              <span>{player.chitCount} {player.chitCount === 1 ? 'CHIT' : 'CHITS'}</span>
              {!player.online && <span className="seat-offline-note">OFFLINE</span>}
              {player.isWinner && <span className="seat-winner-note">WINNER</span>}
            </>
          )}
        </span>
      </span>
      {onKick && !player.online && (
        <button
          type="button"
          onClick={() => onKick(player)}
          disabled={kicking}
          className="parchi-kick"
          aria-label={`${kickLabel || 'Remove'} ${player.name} from the waiting room`}
          title="Remove offline player"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
