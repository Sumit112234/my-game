import { supabase } from '@/lib/supabase'
import { CATEGORY_POINTS } from '@/lib/parchi/themes'

export { CATEGORY_POINTS }

export function categoryPoints(category) {
  return CATEGORY_POINTS[category] ?? CATEGORY_POINTS[CATEGORY_POINTS.length - 1]
}

const ID_KEY = 'parchiPlayerId'
const TOKEN_KEY = 'parchiPlayerToken'
const NAME_KEY = 'parchiPlayerName'
const SHARED_STATE_KEY = 'parchiLastState'

// These resolve through the light/dark tokens in globals.css, so inline styles follow the theme.
export const SEAT_COLORS = [
  'rgb(var(--seat-c0))',
  'rgb(var(--seat-c1))',
  'rgb(var(--seat-c2))',
  'rgb(var(--seat-c3))',
]
export const CATEGORY_COLORS = [
  'rgb(var(--chit-c0))',
  'rgb(var(--chit-c1))',
  'rgb(var(--chit-c2))',
  'rgb(var(--chit-c3))',
]
export const CHIT_CATEGORY_CLASSES = ['chit-cat-0', 'chit-cat-1', 'chit-cat-2', 'chit-cat-3']

const roomStates = new Map()

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

// Identity lives in sessionStorage, matching the other games: every tab is its own player.
export function loadIdentity() {
  if (typeof window === 'undefined') return null
  try {
    let playerId = sessionStorage.getItem(ID_KEY)
    let token = sessionStorage.getItem(TOKEN_KEY)
    if (!playerId) {
      playerId = randomId()
      sessionStorage.setItem(ID_KEY, playerId)
    }
    if (!token) {
      token = randomId()
      sessionStorage.setItem(TOKEN_KEY, token)
    }
    return { playerId, token, name: sessionStorage.getItem(NAME_KEY) || '' }
  } catch {
    return { playerId: randomId(), token: randomId(), name: '' }
  }
}

export function savePlayerName(name) {
  try {
    sessionStorage.setItem(NAME_KEY, String(name || '').trim())
  } catch {}
}

// Server instances share nothing, so each browser keeps the newest sealed room snapshot and
// sends it with every request. The snapshot is opaque (encrypted); only the server can open it.
export function readRoomState(roomId) {
  if (!roomId || typeof window === 'undefined') return null
  if (roomStates.has(roomId)) return roomStates.get(roomId)
  try {
    const stored = JSON.parse(sessionStorage.getItem(`parchiState:${roomId}`) || 'null')
    if (stored && typeof stored.s === 'string') {
      roomStates.set(roomId, stored)
      return stored
    }
  } catch {}
  return null
}

export function writeRoomState(roomId, version, blob) {
  if (!roomId || typeof blob !== 'string' || !blob || typeof window === 'undefined') return false
  const incoming = Number.isFinite(version) ? version : 0
  const current = readRoomState(roomId)
  if (current && current.v > incoming) return false
  if (current && current.v === incoming && current.s === blob) return false
  const next = { v: incoming, s: blob }
  roomStates.set(roomId, next)
  try {
    sessionStorage.setItem(`parchiState:${roomId}`, JSON.stringify(next))
  } catch {}
  try {
    localStorage.setItem(SHARED_STATE_KEY, blob)
  } catch {}
  return true
}

export function readSharedState() {
  if (typeof window === 'undefined') return ''
  try {
    return localStorage.getItem(SHARED_STATE_KEY) || ''
  } catch {
    return ''
  }
}

// Asks the other players at the table to hand over the current snapshot (used before joining by code).
export function requestRoomState(roomId, timeoutMs = 1800) {
  const cached = readRoomState(roomId)
  if (cached?.s) return Promise.resolve(cached)
  if (!roomId || typeof window === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    let channel = null
    let timer = null
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (channel) {
        try {
          supabase.removeChannel(channel)
        } catch {}
      }
      resolve(value)
    }
    try {
      channel = supabase.channel(`parchi-room-${roomId}`, { config: { broadcast: { self: false } } })
      channel.on('broadcast', { event: 'parchi_state' }, (message) => {
        const payload = message?.payload
        if (!payload?.state) return
        const version = Number(payload.version) || 0
        writeRoomState(roomId, version, payload.state)
        finish({ v: version, s: payload.state })
      })
      channel.subscribe((status) => {
        if (status !== 'SUBSCRIBED') return
        try {
          channel.send({ type: 'broadcast', event: 'parchi_need_state', payload: {} })
        } catch {}
      })
      timer = setTimeout(() => finish(null), timeoutMs)
    } catch {
      finish(null)
    }
  })
}

export async function parchiRequest(path, { method = 'GET', body, roomId, state } = {}) {
  try {
    const headers = {}
    if (body) headers['Content-Type'] = 'application/json'
    const relayed = state ?? (roomId ? readRoomState(roomId)?.s : '')
    if (relayed) headers['x-parchi-state'] = relayed
    const response = await fetch(path, {
      method,
      cache: 'no-store',
      headers: Object.keys(headers).length ? headers : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json().catch(() => ({}))
    if (roomId && data?.state && typeof data?.viewer?.version === 'number') {
      writeRoomState(roomId, data.viewer.version, data.state)
    }
    return { ok: response.ok && data?.ok !== false, status: response.status, data }
  } catch {
    return {
      ok: false,
      status: 0,
      data: { ok: false, code: 'NETWORK', message: 'Could not reach the game server. Check your connection and try again.' },
    }
  }
}

export function categoryLetter(category) {
  return String.fromCharCode(65 + category)
}

export const WIN_CHIT_COUNT = 4

// Matches the server rule: four chits of one category win, even when a fifth chit
// (the locked one just received) is also in hand.
export function winningCategory(chits) {
  if (!Array.isArray(chits) || chits.length < WIN_CHIT_COUNT) return null
  const counts = new Map()
  for (const chit of chits) {
    const category = Number(chit?.category)
    const next = (counts.get(category) || 0) + 1
    if (next >= WIN_CHIT_COUNT) return category
    counts.set(category, next)
  }
  return null
}
