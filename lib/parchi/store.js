import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const WAITING_TTL_MS = 6 * 60 * 60 * 1000
const FINISHED_TTL_MS = 24 * 60 * 60 * 1000

const DATA_FILE = process.env.VERCEL
  ? path.join('/tmp', 'parchi-store.json')
  : path.join(process.cwd(), '.parchi-data', 'store.json')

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

export function generateRoomId(rooms) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let id = ''
    for (let i = 0; i < 6; i += 1) id += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)]
    if (!rooms.has(id)) return id
  }
  throw new Error('Unable to allocate a room ID')
}

// Every mutation runs through this queue so simultaneous requests are applied one at a time.
export function transact(mutator) {
  const run = state.lock.then(() => {
    ensureLoaded()
    try {
      return mutator({ rooms: state.rooms, stats: state.stats, now: Date.now(), generateRoomId: () => generateRoomId(state.rooms) })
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

export function readStore(reader) {
  ensureLoaded()
  return reader({ rooms: state.rooms, stats: state.stats, now: Date.now() })
}
