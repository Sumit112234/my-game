import { transact } from '@/lib/parchi/store'
import { createRoom, getViewer } from '@/lib/parchi/engine'
import { errorResponse, json, readBody } from '@/lib/parchi/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const body = await readBody(request)
    const { roomId, viewer, state } = await transact(({ rooms, now, generateRoomId, snapshot }) => {
      const id = generateRoomId()
      const room = createRoom({ roomId: id, ...body }, now)
      rooms.set(id, room)
      return { roomId: id, viewer: getViewer(room, { playerId: body.playerId, token: body.token, now }), state: snapshot(room) }
    })
    return json({ ok: true, roomId, viewer, state }, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
