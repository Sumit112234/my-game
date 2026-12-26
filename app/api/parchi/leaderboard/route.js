import { readStore } from '@/lib/parchi/store'
import { errorResponse, json, readStateHeader } from '@/lib/parchi/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request) {
  try {
    const url = new URL(request.url)
    const playerId = url.searchParams.get('playerId')
    const players = readStore(
      ({ stats }) =>
        [...stats.values()]
          .map((entry) => ({
            id: entry.id,
            name: entry.name,
            gamesPlayed: entry.gamesPlayed,
            wins: entry.wins,
            points: entry.points,
            winRate: entry.gamesPlayed ? Math.round((entry.wins / entry.gamesPlayed) * 1000) / 10 : 0,
            lastPlayedAt: entry.lastPlayedAt,
          }))
          .sort((a, b) => b.points - a.points || b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name))
          .slice(0, 50),
      readStateHeader(request),
    )
    const index = playerId ? players.findIndex((entry) => entry.id === playerId) : -1
    return json({ ok: true, players, yourRank: index >= 0 ? index + 1 : null })
  } catch (error) {
    return errorResponse(error)
  }
}
