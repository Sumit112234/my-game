import { transact } from '@/lib/parchi/store'
import { getViewer, normalizeRoomId, touchPresence } from '@/lib/parchi/engine'
import { GameError } from '@/lib/parchi/errors'
import { errorResponse, json } from '@/lib/parchi/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request, { params }) {
  try {
    const { roomId } = await params
    const url = new URL(request.url)
    const playerId = url.searchParams.get('playerId') || undefined
    const token = url.searchParams.get('token') || undefined

    const { viewer } = await transact(({ rooms, now }) => {
      const code = normalizeRoomId(roomId)
      const room = rooms.get(code)
      if (!room) throw new GameError('ROOM_NOT_FOUND', 'That room no longer exists. Check the code or create a new room.', 404)
      touchPresence(room, { playerId, token }, now)
      return { viewer: getViewer(room, { playerId, token, now }) }
    })
    return json({ ok: true, viewer })
  } catch (error) {
    return errorResponse(error)
  }
}
