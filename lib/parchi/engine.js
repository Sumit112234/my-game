import crypto from 'node:crypto'
import { GameError } from './errors'
import { resolveTheme, CATEGORY_POINTS, CHITS_PER_CATEGORY, CATEGORY_COUNT } from './themes'

export const MAX_PLAYERS = 4
export const ONLINE_WINDOW_MS = 15000
export const NAME_MAX_LENGTH = 20
export const ROOM_ID_PATTERN = /^[A-Z0-9]{6}$/
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/
const MAX_EVENTS = 40

function cleanName(name) {
  if (typeof name !== 'string') throw new GameError('INVALID_NAME', 'Enter your player name.')
  const cleaned = name.trim().replace(/\s+/g, ' ')
  if (cleaned.length < 1 || cleaned.length > NAME_MAX_LENGTH) {
    throw new GameError('INVALID_NAME', `Player names must be between 1 and ${NAME_MAX_LENGTH} characters.`)
  }
  return cleaned
}

function cleanCredential(value, label) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    throw new GameError('INVALID_IDENTITY', `Your ${label} is missing or malformed. Reload the page and try again.`)
  }
  return value
}

export function normalizeRoomId(roomId) {
  const code = String(roomId || '').trim().toUpperCase()
  if (!ROOM_ID_PATTERN.test(code)) throw new GameError('ROOM_NOT_FOUND', 'That room code does not match any room.', 404)
  return code
}

export function cleanVersion(version) {
  return Number.isInteger(version) ? version : null
}

function pushEvent(room, event, now) {
  room.events = [...(room.events || []), { id: crypto.randomUUID(), at: now, ...event }].slice(-MAX_EVENTS)
}

function seatOf(room, seat) {
  return room.players.find((player) => player.seat === seat)
}

function requireMember(room, { playerId, token }, now) {
  if (typeof playerId !== 'string' || typeof token !== 'string') {
    throw new GameError('NOT_A_PLAYER', 'Join this room before taking a turn.', 403)
  }
  const player = room.players.find((entry) => entry.id === playerId)
  if (!player || player.token !== token) {
    throw new GameError('NOT_A_PLAYER', 'You are not a seated player in this room.', 403)
  }
  player.lastSeen = now
  return player
}

function requireHost(room, credentials, now) {
  const player = requireMember(room, credentials, now)
  if (player.id !== room.hostId) throw new GameError('NOT_HOST', 'Only the room host can do that.', 403)
  return player
}

function chitCategory(chitId) {
  return Number(String(chitId).split('-')[0])
}

// A win is four chits of one category. On their turn a player holds five chits (the chit
// they just received plus the four they already had), so the set is found by counting
// categories instead of requiring the whole hand to match.
export function winningCategoryOf(hand) {
  if (!Array.isArray(hand) || hand.length < CHITS_PER_CATEGORY) return null
  const counts = new Map()
  for (const chitId of hand) {
    const category = chitCategory(chitId)
    const next = (counts.get(category) || 0) + 1
    if (next >= CHITS_PER_CATEGORY) return category
    counts.set(category, next)
  }
  return null
}

function dealChits(room) {
  const chitIds = []
  for (let category = 0; category < CATEGORY_COUNT; category += 1) {
    for (let copy = 1; copy <= CHITS_PER_CATEGORY; copy += 1) chitIds.push(`${category}-${copy}`)
  }
  for (let i = chitIds.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1)
    ;[chitIds[i], chitIds[j]] = [chitIds[j], chitIds[i]]
  }
  const hands = {}
  const locked = {}
  for (const player of room.players) {
    hands[player.id] = chitIds.slice(player.seat * CHITS_PER_CATEGORY, (player.seat + 1) * CHITS_PER_CATEGORY)
    locked[player.id] = null
  }
  return { hands, locked }
}

export function createRoom({ roomId, name, playerId, token, themeKey, customCategories }, now) {
  const cleanPlayerName = cleanName(name)
  const id = cleanCredential(playerId, 'player ID')
  const secret = cleanCredential(token, 'player token')
  const theme = resolveTheme({ themeKey, customCategories })
  const room = {
    id: roomId,
    createdAt: now,
    updatedAt: now,
    version: 1,
    status: 'waiting',
    hostId: id,
    theme,
    customCategories: theme.isCustom ? theme.categories : null,
    round: 0,
    lastRecordedRound: 0,
    players: [{ id, name: cleanPlayerName, token: secret, seat: 0, lastSeen: now, joinedAt: now }],
    hands: {},
    locked: {},
    turnSeat: null,
    winnerId: null,
    startedAt: null,
    finishedAt: null,
    lastMove: null,
    events: [],
  }
  pushEvent(room, { type: 'room_created', name: cleanPlayerName }, now)
  return room
}

export function joinRoom(room, { name, playerId, token }, now) {
  const id = cleanCredential(playerId, 'player ID')
  const secret = cleanCredential(token, 'player token')
  const lead = cleanName(name)

  const existing = room.players.find((player) => player.id === id)
  if (existing) {
    if (existing.token !== secret) throw new GameError('IDENTITY_CONFLICT', 'That player ID belongs to someone else in this room.', 403)
    if (existing.name !== lead) {
      existing.name = lead
      room.version += 1
      room.updatedAt = now
    }
    existing.lastSeen = now
    return existing
  }

  if (room.players.length >= MAX_PLAYERS) throw new GameError('ROOM_FULL', 'This room already has four players.', 409)
  if (room.status !== 'waiting') throw new GameError('GAME_IN_PROGRESS', 'This game is already under way.', 409)
  if (room.players.some((player) => player.name.toLowerCase() === lead.toLowerCase())) {
    throw new GameError('NAME_TAKEN', 'That name is already taken in this room. Pick another one.', 409)
  }

  const seat = room.players.length
  const player = { id, name: lead, token: secret, seat, lastSeen: now, joinedAt: now }
  room.players.push(player)
  room.version += 1
  room.updatedAt = now
  pushEvent(room, { type: 'player_joined', name: lead, seat }, now)
  return player
}

export function setTheme(room, credentials, { themeKey, customCategories }, now) {
  requireHost(room, credentials, now)
  if (room.status !== 'waiting') throw new GameError('GAME_IN_PROGRESS', 'The theme is locked once the game has started.', 409)
  const theme = resolveTheme({ themeKey, customCategories })
  room.theme = theme
  room.customCategories = theme.isCustom ? theme.categories : null
  room.version += 1
  room.updatedAt = now
  pushEvent(room, { type: 'theme_changed', themeName: theme.name, categories: theme.categories }, now)
}

export function startGame(room, credentials, now) {
  requireHost(room, credentials, now)
  if (room.status !== 'waiting') throw new GameError('GAME_IN_PROGRESS', 'This game has already started.', 409)
  if (room.players.length !== MAX_PLAYERS) {
    throw new GameError('NEED_FOUR_PLAYERS', 'All four players must join before the game can start.', 409)
  }
  const { hands, locked } = dealChits(room)
  room.hands = hands
  room.locked = locked
  room.status = 'active'
  room.round += 1
  // Any of the four seats can open the round.
  room.turnSeat = crypto.randomInt(MAX_PLAYERS)
  room.winnerId = null
  room.startedAt = now
  room.finishedAt = null
  room.lastMove = null
  room.events = []
  room.version += 1
  room.updatedAt = now
  const opener = seatOf(room, room.turnSeat)
  pushEvent(room, { type: 'game_started', themeName: room.theme.name, name: opener?.name }, now)
}

export function passChit(room, credentials, { chitId, version }, now) {
  const player = requireMember(room, credentials, now)
  if (room.status === 'finished') throw new GameError('GAME_FINISHED', 'This round is already over.', 409)
  if (room.status !== 'active') throw new GameError('GAME_NOT_ACTIVE', 'The game has not started yet.', 409)

  const current = seatOf(room, room.turnSeat)
  if (!current || current.id !== player.id) throw new GameError('NOT_YOUR_TURN', 'Hold on — it is not your turn yet.', 409)
  if (cleanVersion(version) === null || version !== room.version) {
    throw new GameError('STALE_STATE', 'The table moved on without you. Your hand has been refreshed.', 409)
  }

  const hand = room.hands[player.id] || []
  if (typeof chitId !== 'string' || !hand.includes(chitId)) {
    throw new GameError('CHIT_NOT_IN_HAND', 'That chit is not part of your hand.', 422)
  }
  if (room.locked[player.id] === chitId) {
    throw new GameError('CHIT_LOCKED', 'You just received that chit — pass a different one.', 422)
  }

  const nextSeat = (room.turnSeat + 1) % MAX_PLAYERS
  const next = seatOf(room, nextSeat)
  room.hands[player.id] = hand.filter((id) => id !== chitId)
  room.hands[next.id] = [...room.hands[next.id], chitId]
  room.locked[player.id] = null
  room.locked[next.id] = chitId
  room.turnSeat = nextSeat
  room.version += 1
  room.updatedAt = now
  const label = room.theme.categories[chitCategory(chitId)]
  room.lastMove = {
    id: crypto.randomUUID(),
    fromId: player.id,
    fromName: player.name,
    toId: next.id,
    toName: next.name,
    chitId,
    category: chitCategory(chitId),
    label,
    at: now,
  }
  pushEvent(room, { type: 'pass', fromName: player.name, toName: next.name, label, category: chitCategory(chitId) }, now)
}

export function claimWin(room, credentials, now) {
  const player = requireMember(room, credentials, now)
  if (room.status === 'finished') throw new GameError('GAME_FINISHED', 'This round is already over.', 409)
  if (room.status !== 'active') throw new GameError('GAME_NOT_ACTIVE', 'The game has not started yet.', 409)

  const hand = room.hands[player.id] || []
  const winningCategory = winningCategoryOf(hand)
  if (winningCategory === null) {
    room.version += 1
    room.updatedAt = now
    pushEvent(room, { type: 'claim_rejected', name: player.name }, now)
    return { won: false, message: 'Not yet — four chits in your hand must share the same category.' }
  }

  room.status = 'finished'
  room.winnerId = player.id
  room.finishedAt = now
  room.version += 1
  room.updatedAt = now
  const points = CATEGORY_POINTS[winningCategory]
  pushEvent(
    room,
    { type: 'win', name: player.name, category: winningCategory, label: room.theme.categories[winningCategory], points },
    now,
  )
  return { won: true, winnerId: player.id, category: winningCategory, points }
}

export function rematch(room, credentials, now) {
  requireHost(room, credentials, now)
  if (room.status !== 'finished') throw new GameError('GAME_STILL_RUNNING', 'Finish the current round before starting a new one.', 409)
  if (room.players.length !== MAX_PLAYERS) throw new GameError('NEED_FOUR_PLAYERS', 'All four players are needed for a rematch.', 409)
  // The player who won the last round passes the first chit of the rematch.
  const previousWinner = room.players.find((player) => player.id === room.winnerId) || null
  const { hands, locked } = dealChits(room)
  room.hands = hands
  room.locked = locked
  room.status = 'active'
  room.round += 1
  room.turnSeat = previousWinner ? previousWinner.seat : crypto.randomInt(MAX_PLAYERS)
  room.winnerId = null
  room.startedAt = now
  room.finishedAt = null
  room.lastMove = null
  room.events = []
  room.version += 1
  room.updatedAt = now
  pushEvent(room, { type: 'rematch', round: room.round, name: previousWinner?.name }, now)
}

export function kickPlayer(room, credentials, { targetId }, now) {
  requireHost(room, credentials, now)
  if (room.status !== 'waiting') throw new GameError('GAME_IN_PROGRESS', 'Players can only be removed from the waiting room.', 409)
  const target = room.players.find((player) => player.id === targetId)
  if (!target) throw new GameError('PLAYER_NOT_FOUND', 'That player is no longer in the room.', 404)
  if (target.id === room.hostId) throw new GameError('CANNOT_REMOVE_HOST', 'The host cannot remove themselves.', 422)
  if (now - target.lastSeen <= ONLINE_WINDOW_MS) throw new GameError('PLAYER_ONLINE', 'That player is still connected.', 409)
  room.players = room.players.filter((player) => player.id !== target.id).map((player, index) => ({ ...player, seat: index }))
  room.version += 1
  room.updatedAt = now
  pushEvent(room, { type: 'player_left', name: target.name }, now)
}

export function touchPresence(room, { playerId, token }, now) {
  const player = room.players.find((entry) => entry.id === playerId)
  if (!player || player.token !== token) return false
  if (now - player.lastSeen > 4000) {
    player.lastSeen = now
    return true
  }
  return false
}

export function recordRoundResult(room, stats, now) {
  if (room.lastRecordedRound >= room.round || !room.winnerId) return false
  room.lastRecordedRound = room.round
  const winningCategory = winningCategoryOf(room.hands?.[room.winnerId] || [])
  const reward = winningCategory === null ? 0 : CATEGORY_POINTS[winningCategory]
  for (const player of room.players) {
    const current = stats.get(player.id) || { id: player.id, name: player.name, gamesPlayed: 0, wins: 0, points: 0, lastPlayedAt: null }
    const isWinner = player.id === room.winnerId
    stats.set(player.id, {
      ...current,
      name: player.name,
      gamesPlayed: current.gamesPlayed + 1,
      wins: current.wins + (isWinner ? 1 : 0),
      points: current.points + (isWinner ? reward : 0),
      lastPlayedAt: now,
    })
  }
  return true
}

export function getViewer(room, { playerId, token, now }) {
  const member = typeof playerId === 'string' ? room.players.find((player) => player.id === playerId) : null
  const authorized = member && member.token === token ? member : null
  const categories = room.theme.categories

  const players = [...room.players]
    .sort((a, b) => a.seat - b.seat)
    .map((player) => ({
      id: player.id,
      seat: player.seat,
      name: player.name,
      isHost: player.id === room.hostId,
      online: now - player.lastSeen <= ONLINE_WINDOW_MS,
      isTurn: room.status === 'active' && player.seat === room.turnSeat,
      chitCount: room.status === 'waiting' ? 0 : (room.hands[player.id] || []).length,
      isWinner: room.status === 'finished' && room.winnerId === player.id,
    }))

  const turnPlayer = room.status === 'active' ? seatOf(room, room.turnSeat) : null
  const winnerPlayer = room.winnerId ? room.players.find((player) => player.id === room.winnerId) : null
  const winningCategory = winnerPlayer ? winningCategoryOf(room.hands?.[winnerPlayer.id] || []) : null

  return {
    roomId: room.id,
    status: room.status,
    round: room.round,
    version: room.version,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    hostId: room.hostId,
    maxPlayers: MAX_PLAYERS,
    theme: {
      key: room.theme.key,
      name: room.theme.name,
      categories,
      points: CATEGORY_POINTS,
      isCustom: Boolean(room.theme.isCustom),
    },
    players,
    turn: turnPlayer ? { seat: room.turnSeat, playerId: turnPlayer.id, name: turnPlayer.name } : null,
    lastMove: room.lastMove,
    winner: winnerPlayer
      ? {
          id: winnerPlayer.id,
          name: winnerPlayer.name,
          seat: winnerPlayer.seat,
          category: winningCategory,
          label: winningCategory === null ? null : categories[winningCategory],
          points: winningCategory === null ? null : CATEGORY_POINTS[winningCategory],
        }
      : null,
    startedAt: room.startedAt,
    finishedAt: room.finishedAt,
    events: (room.events || []).slice(-30),
    you: authorized
      ? {
          id: authorized.id,
          name: authorized.name,
          seat: authorized.seat,
          isHost: authorized.id === room.hostId,
          hand: (room.hands[authorized.id] || []).map((chitId) => {
            const category = chitCategory(chitId)
            return { id: chitId, category, label: categories[category], points: CATEGORY_POINTS[category] }
          }),
          lockedChitId: room.locked?.[authorized.id] || null,
          canPass: room.status === 'active' && room.turnSeat === authorized.seat,
        }
      : null,
    spectator: !authorized,
  }
}
