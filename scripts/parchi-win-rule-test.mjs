// End-to-end check for the 16 Parchi win rule. Run with the dev server up:
//   node scripts/parchi-win-rule-test.mjs
// Verifies that a turn player holding five chits — the locked one just received plus
// four of a kind — can claim the win, and that a hand without four of a kind is rejected.
const BASE = process.env.PARCHI_TEST_BASE || 'http://localhost:3000'

let failures = 0
function check(name, condition, extra = '') {
  if (condition) console.log(`PASS ${name}`)
  else {
    failures += 1
    console.log(`FAIL ${name} ${extra}`)
  }
}

async function post(path, body) {
  const res = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}
async function get(path) {
  const res = await fetch(BASE + path)
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

const stamp = `${Date.now()}-${Math.floor(Math.random() * 1000)}`
const ids = [1, 2, 3, 4].map((n) => ({ name: `W${n}`, playerId: `win-${n}-${stamp}`, token: `wintoken-${n}-${stamp}-zzzz` }))
const view = async (id) => (await get(`/api/parchi/rooms/${roomId}?playerId=${id.playerId}&token=${id.token}`)).body.viewer

const created = await post('/api/parchi/rooms', ids[0])
const roomId = created.body.roomId
for (let i = 1; i < 4; i += 1) await post(`/api/parchi/rooms/${roomId}/join`, ids[i])
const started = await post(`/api/parchi/rooms/${roomId}/start`, ids[0])
check('game started', started.status === 200 && started.body.viewer.status === 'active')

const startViews = await Promise.all(ids.map(view))
const anyFour = (hand) => {
  const counts = {}
  for (const chit of hand) counts[chit.category] = (counts[chit.category] || 0) + 1
  return Object.values(counts).some((count) => count >= 4)
}

const nonWinner = startViews.find((entry) => !anyFour(entry.you.hand))
if (nonWinner) {
  const rejected = await post(`/api/parchi/rooms/${roomId}/win`, ids.find((id) => id.playerId === nonWinner.you.id))
  check('win without four of a kind is rejected', rejected.status === 422 && rejected.body.code === 'INVALID_CLAIM', JSON.stringify(rejected).slice(0, 240))
  check('round stays active after a rejected claim', rejected.body.viewer?.status === 'active')
}

// The opening seat is random, so target the seat right after it: that seat receives a
// chit before its first pass, so it holds five chits on its turn — exactly the situation
// the win rule has to accept. Every other seat sends the target's favourite category
// clockwise; the target hoards it and passes everything else.
const startSeat = started.body.viewer.turn.seat
check('opening seat is one of the four players', Number.isInteger(startSeat) && startSeat >= 0 && startSeat < 4)
const target = ids[(startSeat + 1) % 4]
const targetChits = startViews.find((entry) => entry.you.id === target.playerId).you.hand
const counts = [0, 0, 0, 0]
for (const chit of targetChits) counts[chit.category] += 1
const category = counts.indexOf(Math.max(...counts))
console.log(`opening seat ${startSeat}; target hoards category ${category} (${JSON.stringify(targetChits.map((chit) => chit.label))})`)
check(
  'hand chits carry their category points',
  targetChits.every((chit) => chit.points === [100, 200, 300, 400][chit.category]),
  JSON.stringify(targetChits),
)

let turnSeat = startSeat
let wonWithFive = false
let claimViewer = null
for (let step = 0; step < 300 && !wonWithFive; step += 1) {
  const actor = ids[turnSeat]
  const actorView = await view(actor)
  if (actorView.status === 'finished') break
  const eligible = actorView.you.hand.filter((chit) => chit.id !== actorView.you.lockedChitId)
  const chosen =
    actor.playerId === target.playerId
      ? eligible.find((chit) => chit.category !== category) || eligible[0]
      : eligible.find((chit) => chit.category === category) || eligible[0]
  const passed = await post(`/api/parchi/rooms/${roomId}/pass`, { ...actor, chitId: chosen.id, version: actorView.version })
  if (passed.status !== 200) {
    check('pass accepted while funnelling chits', false, `step=${step} ${JSON.stringify(passed).slice(0, 200)}`)
    break
  }
  turnSeat = (turnSeat + 1) % 4
  if (ids[turnSeat].playerId !== target.playerId) continue

  const receiverView = await view(target)
  const hand = receiverView.you.hand
  const matching = hand.filter((chit) => chit.category === category).length
  if (matching < 4) continue
  check('target holds four of a kind on their turn', hand.length >= 4, `hand=${JSON.stringify(hand.map((chit) => chit.id))}`)
  check(
    'winning turn hand holds five chits including the locked one',
    hand.length === 5 && receiverView.you.lockedChitId !== null,
    `len=${hand.length} locked=${receiverView.you.lockedChitId}`,
  )
  const claim = await post(`/api/parchi/rooms/${roomId}/win`, target)
  check('five-chit hand with four of a kind wins', claim.status === 200 && claim.body.viewer?.status === 'finished', JSON.stringify(claim).slice(0, 300))
  check('winner category is the matching set', claim.body.viewer?.winner?.category === category, JSON.stringify(claim.body.viewer?.winner))
  check('win event names the matching category', (claim.body.viewer?.events || []).some((event) => event.type === 'win' && event.category === category))
  wonWithFive = claim.status === 200
  claimViewer = claim.body.viewer
}

check('round reached a valid five-chit win', wonWithFive, `steps=${turnSeat} winner=${JSON.stringify(claimViewer?.winner)}`)
if (wonWithFive) {
  const expectedPoints = [100, 200, 300, 400][category]
  check(
    'win awards the points of the completed category',
    claimViewer.winner?.points === expectedPoints,
    `expected=${expectedPoints} winner=${JSON.stringify(claimViewer.winner)}`,
  )
  check(
    'win event carries the awarded points',
    (claimViewer.events || []).some((event) => event.type === 'win' && event.points === expectedPoints),
    JSON.stringify(claimViewer.events?.slice(-3)),
  )
  const lb = await get(`/api/parchi/leaderboard?playerId=${target.playerId}`)
  const stats = lb.body.players.find((entry) => entry.id === target.playerId)
  check('leaderboard credits the category points', stats && stats.points === expectedPoints, JSON.stringify(stats))

  const again = await post(`/api/parchi/rooms/${roomId}/pass`, { ...target, chitId: 'x-y', version: claimViewer.version })
  check('no further passes after the win', again.status === 409, JSON.stringify(again).slice(0, 200))

  const rematchRes = await post(`/api/parchi/rooms/${roomId}/rematch`, ids[0])
  check(
    'rematch starts with the previous winner',
    rematchRes.status === 200 && rematchRes.body.viewer.turn?.playerId === target.playerId && rematchRes.body.viewer.round === 2,
    JSON.stringify({ status: rematchRes.status, turn: rematchRes.body.viewer?.turn, round: rematchRes.body.viewer?.round }),
  )
}

console.log(failures === 0 ? '\nALL WIN-RULE CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
