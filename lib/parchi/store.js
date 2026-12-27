import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { openSnapshot, sealSnapshot } from './snapshot'

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const WAITING_TTL_MS = 6 * 60 * 60 * 1000
const FINISHED_TTL_MS = 24 * 60 * 60 * 1000
const SEALED_EVENT_LIMIT = 12

const DATA_FILE =
  process.env.PARCHI_STORE_FILE ||
  (process.env.VERCEL ? path.join('/tmp', 'parchi-store.json') : path.join(process.cwd(), '.parchi-data', 'store.json'))

const root = globalThis
if (!root.__parchiStore) {
  root.__parchiStore = { loaded: false, rooms: new Map(), stats: new Map(), lock: Promise.resolve() }
}
const state = root.__parchiStore

function prune(now) {
  for (const [id, room] of state.rooms) {
    const ttl = room.status === 'finished' ? FINISHED_TTL_MS : WAITING_TTL_MS
    const lastTouched = Math.max(room.updatedAt || 0, ...room.players.map((player) => player.lastSeen || 0))
    if (now - lastTouched > ttl) state.rooms.delete(id)
  }
}

function ensureLoaded() {
  if (state.loaded) return
  state.loaded = true
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
    for (const room of raw.rooms || []) state.rooms.set(room.id, room)
    for (const entry of raw.stats || []) state.stats.set(entry.id, entry)
    prune(Date.now())
  } catch {}
}

function persist() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
    const payload = JSON.stringify({ rooms: [...state.rooms.values()], stats: [...state.stats.values()] })
    fs.writeFileSync(DATA_FILE, payload)
  } catch {}
}

// Adopts a room relayed from another instance unless this instance already holds a newer version.
function hydrate(sealed) {
  const payload = openSnapshot(sealed)
  if (!payload) return
  const room = payload.room
  if (typeof room.id !== 'string' || !room.id) return
  const current = state.rooms.get(room.id)
  const currentVersion = Number(current?.version) || 0
  const incomingVersion = Number(room.version) || 0
  if (!current || currentVersion < incomingVersion) {
    state.rooms.set(room.id, room)
  } else if (currentVersion === incomingVersion && Array.isArray(room.players)) {
    // Same version: keep local game data, but take any fresher "last seen" stamps so
    // online badges stay accurate across instances.
    for (const player of room.players) {
      const mine = current.players.find((entry) => entry.id === player.id)
      if (mine && (Number(player.lastSeen) || 0) > (Number(mine.lastSeen) || 0)) mine.lastSeen = player.lastSeen
    }
  }
  for (const entry of payload.stats || []) {
    if (!entry || typeof entry.id !== 'string') continue
    const existing = state.stats.get(entry.id)
    if (!existing || (Number(entry.gamesPlayed) || 0) > (Number(existing.gamesPlayed) || 0)) state.stats.set(entry.id, entry)
  }
}

function snapshotRoom(room) {
  const stats = (room.players || []).map((player) => state.stats.get(player.id)).filter(Boolean)
  return sealSnapshot({ room: { ...room, events: (room.events || []).slice(-SEALED_EVENT_LIMIT) }, stats })
}

function context() {
  return {
    rooms: state.rooms,
    stats: state.stats,
    now: Date.now(),
    generateRoomId: () => generateRoomId(state.rooms),
    snapshot: snapshotRoom,
  }
}

export function generateRoomId(rooms) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let id = ''
    for (let i = 0; i < 6; i += 1) id += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)]
    if (!rooms.has(id)) return id
  }
  throw new Error('Unable to allocate a room ID')
}

// Every mutation runs through this queue so simultaneous requests are applied one at a time.
export function transact(mutator, sealed) {
  const run = state.lock.then(() => {
    ensureLoaded()
    if (sealed) hydrate(sealed)
    try {
      return mutator(context())
    } finally {
      persist()
    }
  })
  state.lock = run.then(
    () => undefined,
    () => undefined,
  )
  return run
}

export function readStore(reader, sealed) {
  ensureLoaded()
  if (sealed) hydrate(sealed)
  return reader(context())
}
