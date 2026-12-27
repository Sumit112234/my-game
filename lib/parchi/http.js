import { GameError } from './errors'
import { getViewer, normalizeRoomId } from './engine'

export const STATE_HEADER = 'x-parchi-state'

export function json(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function readStateHeader(request) {
  const value = request.headers.get(STATE_HEADER)
  return typeof value === 'string' && value ? value : undefined
}

export async function readBody(request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return {}
  return body
}

export function errorResponse(error) {
  if (error instanceof GameError) {
    return json(
      { ok: false, code: error.code, message: error.message, viewer: error.viewer || null, state: error.state || null },
      error.status,
    )
  }
  console.error('[parchi] unexpected error:', error)
  return json({ ok: false, code: 'SERVER_ERROR', message: 'Something went wrong on the game server. Please try again.' }, 500)
}

// Runs a room mutation, then answers with the caller's private view of the room.
// On a rule violation the fresh view and sealed state are attached so the client can resync immediately.
export function runRoomAction({ rooms, now, roomId, credentials, action, snapshot }) {
  const code = normalizeRoomId(roomId)
  const room = rooms.get(code)
  if (!room) throw new GameError('ROOM_NOT_FOUND', 'That room no longer exists. Check the code or create a new room.', 404)
  const viewerFor = () => getViewer(room, { playerId: credentials.playerId, token: credentials.token, now })
  try {
    action(room)
  } catch (error) {
    if (error instanceof GameError) {
      error.viewer = viewerFor()
      if (snapshot) error.state = snapshot(room)
    }
    throw error
  }
  return viewerFor()
}
