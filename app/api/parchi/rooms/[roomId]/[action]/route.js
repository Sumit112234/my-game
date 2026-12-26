import { transact } from '@/lib/parchi/store'
import { claimWin, joinRoom, kickPlayer, passChit, recordRoundResult, rematch, setTheme, startGame } from '@/lib/parchi/engine'
import { errorResponse, json, readBody, runRoomAction } from '@/lib/parchi/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ACTIONS = {
  join: (room, body, now) => joinRoom(room, body, now),
  theme: (room, body, now) => setTheme(room, { playerId: body.playerId, token: body.token }, body, now),
  start: (room, body, now) => startGame(room, { playerId: body.playerId, token: body.token }, now),
  pass: (room, body, now) => passChit(room, { playerId: body.playerId, token: body.token }, { chitId: body.chitId, version: body.version }, now),
  win: (room, body, now, stats) => {
    const outcome = claimWin(room, { playerId: body.playerId, token: body.token }, now)
    if (outcome.won) recordRoundResult(room, stats, now)
    return outcome
  },
  rematch: (room, body, now) => rematch(room, { playerId: body.playerId, token: body.token }, now),
  kick: (room, body, now) => kickPlayer(room, { playerId: body.playerId, token: body.token }, { targetId: body.targetId }, now),
}

export async function POST(request, { params }) {
  try {
    const { roomId, action } = await params
    const handler = ACTIONS[String(action || '').toLowerCase()]
    if (!handler) return json({ ok: false, code: 'UNKNOWN_ACTION', message: 'Unknown game action.' }, 404)

    const body = await readBody(request)
    const credentials = { playerId: body.playerId, token: body.token }
    const { viewer, outcome } = await transact(({ rooms, stats, now }) => {
      let result
      const nextViewer = runRoomAction({
        rooms,
        now,
        roomId,
        credentials,
        action: (room) => {
          result = handler(room, body, now, stats) || {}
        },
      })
      return { viewer: nextViewer, outcome: result }
    })

    if (outcome.won === false) {
      return json({ ok: false, code: 'INVALID_CLAIM', message: outcome.message, viewer }, 422)
    }
    return json({ ok: true, viewer, won: outcome.won === true ? true : undefined })
  } catch (error) {
    return errorResponse(error)
  }
}
