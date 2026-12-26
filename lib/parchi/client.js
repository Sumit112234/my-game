const ID_KEY = 'parchiPlayerId'
const TOKEN_KEY = 'parchiPlayerToken'
const NAME_KEY = 'parchiPlayerName'

export const SEAT_COLORS = ['#00ff88', '#00d4ff', '#ff00aa', '#ffe14d']
export const CATEGORY_COLORS = ['#ff3fb4', '#46d9ff', '#39ffa4', '#ffe14d']
export const CHIT_CATEGORY_CLASSES = ['chit-cat-0', 'chit-cat-1', 'chit-cat-2', 'chit-cat-3']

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

export async function parchiRequest(path, { method = 'GET', body } = {}) {
  try {
    const response = await fetch(path, {
      method,
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    const data = await response.json().catch(() => ({}))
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
