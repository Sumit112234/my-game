// Proves a room survives requests landing on different server instances.
// Start two dev servers with separate stores, then run:
//   PARCHI_STORE_FILE=/tmp/parchi-b.json next dev -p 3010
//   node scripts/parchi-multi-instance-test.mjs
const A = process.env.PARCHI_TEST_BASE_A || 'http://localhost:3000'
const B = process.env.PARCHI_TEST_BASE_B || 'http://localhost:3010'

let failures = 0
function check(name, condition, extra = '') {
  if (condition) {
    console.log(`PASS ${name}`)
  } else {
    failures += 1
    console.log(`FAIL ${name} ${extra}`)
  }
}

async function call(base, path, { method = 'GET', body, state } = {}) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (state) headers['x-parchi-state'] = state
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
const ids = [1, 2, 3, 4].map((n) => ({
  name: `M${n}`,
  playerId: `player-${n}-${stamp}`,
  token: `token-${n}-zzzzzzzzzzzzzzzz`,
}))

// Make sure instance B has booted its empty store before the room exists.
await call(B, '/api/parchi/leaderboard')

const created = await call(A, '/api/parchi/rooms', { method: 'POST', body: ids[0] })
check('room created on instance A', created.status === 201 && /^[A-Z0-9]{6}$/.test(created.body.roomId), JSON.stringify(created).slice(0, 200))
const roomId = created.body.roomId
let state = created.body.state
check('create response carries a sealed state blob', typeof state === 'string' && state.length > 40 && state.length < 6000, `len=${state?.length}`)

const coldRead = await call(B, `/api/parchi/rooms/${roomId}?playerId=${ids[0].playerId}&token=${ids[0].token}`)
check('instance B without state reports ROOM_NOT_FOUND', coldRead.status === 404 && coldRead.body.code === 'ROOM_NOT_FOUND', JSON.stringify(coldRead).slice(0, 160))

const relayedRead = await call(B, `/api/parchi/rooms/${roomId}?playerId=${ids[0].playerId}&token=${ids[0].token}`, { state })
check('instance B rebuilds the room from the relayed state', relayedRead.status === 200 && relayedRead.body.viewer?.roomId === roomId, JSON.stringify(relayedRead).slice(0, 160))
state = relayedRead.body.state || state

const join2 = await call(B, `/api/parchi/rooms/${roomId}/join`, { method: 'POST', body: ids[1], state })
check('player 2 joins on instance B', join2.status === 200 && join2.body.viewer?.players.length === 2, JSON.stringify(join2).slice(0, 160))
state = join2.body.state

const join3 = await call(A, `/api/parchi/rooms/${roomId}/join`, { method: 'POST', body: ids[2], state })
check('player 3 joins on instance A from relayed state', join3.status === 200 && join3.body.viewer?.players.length === 3, JSON.stringify(join3).slice(0, 160))
state = join3.body.state

const join4 = await call(B, `/api/parchi/rooms/${roomId}/join`, { method: 'POST', body: ids[3], state })
check('player 4 joins on instance B from relayed state', join4.status === 200 && join4.body.viewer?.players.length === 4, JSON.stringify(join4).slice(0, 160))
state = join4.body.state

const started = await call(A, `/api/parchi/rooms/${roomId}/start`, { method: 'POST', body: ids[0], state })
check('host starts the game on instance A', started.status === 200 && started.body.viewer?.status === 'active', JSON.stringify(started).slice(0, 160))
state = started.body.state
check('sealed state stays small during play', typeof state === 'string' && state.length < 6000, `len=${state?.length}`)

const openerSeat = started.body.viewer?.turn?.seat
const opener = ids[openerSeat]
const p1View = await call(B, `/api/parchi/rooms/${roomId}?playerId=${opener.playerId}&token=${opener.token}`, { state })
const p1Hand = p1View.body.viewer?.you?.hand || []
check('opener sees own four chits on instance B', p1View.status === 200 && p1Hand.length === 4, JSON.stringify(p1View).slice(0, 160))
check('viewer response leaks no tokens or full hands', !JSON.stringify(p1View.body).includes(ids[1].token) && !JSON.stringify(p1View.body).includes('"hands"'))

const chitId = p1Hand.find((chit) => chit.id !== p1View.body.viewer.you.lockedChitId)?.id
const passed = await call(B, `/api/parchi/rooms/${roomId}/pass`, {
  method: 'POST',
  body: { ...opener, chitId, version: p1View.body.viewer.version },
  state,
})
check('opener passes a chit on instance B', passed.status === 200 && passed.body.viewer?.version === p1View.body.viewer.version + 1, JSON.stringify(passed).slice(0, 160))
state = passed.body.state

// Instance A only knows version 5 so far. Once the browser relays version 6 to it, A must not
// fall back to the older snapshot it was holding, and a replayed pass must be refused.
const relayedToA = await call(A, `/api/parchi/rooms/${roomId}?playerId=${opener.playerId}&token=${opener.token}`, { state })
check('instance A adopts the newer relayed state', relayedToA.status === 200 && relayedToA.body.viewer?.version === passed.body.viewer.version, JSON.stringify(relayedToA).slice(0, 160))

const replay = await call(A, `/api/parchi/rooms/${roomId}/pass`, {
  method: 'POST',
  body: { ...opener, chitId, version: p1View.body.viewer.version },
  state: started.body.state,
})
check(
  'stale relay cannot undo a pass on another instance',
  replay.status === 409 && ['STALE_STATE', 'NOT_YOUR_TURN'].includes(replay.body.code) && replay.body.viewer?.version === passed.body.viewer.version,
  JSON.stringify(replay).slice(0, 160),
)

const tampered = await call(B, `/api/parchi/rooms/${roomId}?playerId=${ids[1].playerId}&token=${ids[1].token}`, { state: '1.aaaa.bbbb.cccc' })
check('forged state blob is ignored, memory still answers', tampered.status === 200 && tampered.body.viewer?.version === passed.body.viewer.version, JSON.stringify(tampered).slice(0, 160))

const oversized = await call(B, `/api/parchi/rooms/${roomId}`, { state: 'x'.repeat(9000) })
check('oversized state blob is ignored', oversized.status === 200, JSON.stringify(oversized).slice(0, 120))

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
