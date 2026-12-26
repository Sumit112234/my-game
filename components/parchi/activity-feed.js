'use client'

import { CATEGORY_COLORS } from '@/lib/parchi/client'

function describe(event) {
  switch (event.type) {
    case 'pass':
      return { text: `${event.fromName} passed ${event.label} to ${event.toName}`, color: CATEGORY_COLORS[event.category] }
    case 'win':
      return { text: `${event.name} won with four ${event.label} chits`, color: CATEGORY_COLORS[event.category] }
    case 'claim_rejected':
      return { text: `${event.name} called I Won — not a matching set yet`, color: '#ffe14d' }
    case 'game_started':
      return { text: `Round dealt — theme: ${event.themeName}`, color: '#ff3fb4' }
    case 'rematch':
      return { text: `Round ${event.round} dealt`, color: '#ff3fb4' }
    case 'theme_changed':
      return { text: `Host picked the theme: ${event.themeName}`, color: '#46d9ff' }
    case 'player_joined':
      return { text: `${event.name} took seat ${event.seat + 1}`, color: '#39ffa4' }
    case 'player_left':
      return { text: `${event.name} left the room`, color: '#ffffff80' }
    case 'room_created':
      return { text: `${event.name} opened the room`, color: '#ff3fb4' }
    default:
      return { text: 'Table updated', color: '#ffffff60' }
  }
}

function formatTime(timestamp) {
  try {
    return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

export default function ActivityFeed({ events }) {
  const items = [...(events || [])].reverse()

  return (
    <section className="glass rounded-2xl border border-white/10 p-4" aria-label="Table activity">
      <header className="mb-3 flex items-center gap-2">
        <span className="font-mono text-[10px] tracking-[0.2em] text-white/50">TABLE ACTIVITY</span>
        <span className="h-px flex-1 bg-white/10" />
      </header>
      {items.length === 0 ? (
        <p className="py-3 font-mono text-[10px] tracking-[0.14em] text-white/30">THE TABLE IS QUIET FOR NOW</p>
      ) : (
        <ol className="parchi-feed">
          {items.slice(0, 14).map((event) => {
            const { text, color } = describe(event)
            return (
              <li key={event.id} className="parchi-feed-item">
                <span className="parchi-feed-dot" style={{ background: color, boxShadow: `0 0 8px ${color}` }} aria-hidden="true" />
                <span className="flex-1 text-sm leading-snug text-white/70">{text}</span>
                <time className="font-mono text-[10px] text-white/30" dateTime={new Date(event.at).toISOString()}>
                  {formatTime(event.at)}
                </time>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
