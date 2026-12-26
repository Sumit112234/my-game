import { transact } from '@/lib/parchi/store'
import { createRoom, getViewer } from '@/lib/parchi/engine'
import { errorResponse, json, readBody } from '@/lib/parchi/http'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request) {
  try {
    const body = await readBody(request)
    const { roomId, viewer } = await transact(({ rooms, now, generateRoomId }) => {
      const id = generateRoomId()
      const room = createRoom({ roomId: id, ...body }, now)
      rooms.set(id, room)
      return { roomId: id, viewer: getViewer(room, { playerId: body.playerId, token: body.token, now }) }
    })
    return json({ ok: true, roomId, viewer }, 201)
  } catch (error) {
    return errorResponse(error)
  }
}
