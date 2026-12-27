// Integration test for the 16 Parchi API rules. Run with the dev server up:
//   node scripts/parchi-api-test.mjs
const BASE = process.env.PARCHI_TEST_BASE || 'http://localhost:3000'

let failures = 0
function check(name, condition, extra = '') {
  if (condition) {
    console.log(`PASS ${name}`)
  } else {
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
function identity(n) {
  return { name: `P${n}`, playerId: `player-${n}-${stamp}`, token: `token-${n}-zzzzzzzzzzzzzzzz` }
}

const ids = [identity(1), identity(2), identity(3), identity(4)]

// 1. Create room
const created = await post('/api/parchi/rooms', ids[0])
check('create room', created.status === 201 && created.body.ok && /^[A-Z0-9]{6}$/.test(created.body.roomId), JSON.stringify(created))
const roomId = created.body.roomId
const bad = await post('/api/parchi/rooms', { ...ids[0], name: '' })
check('reject empty name', bad.status === 400 && bad.body.code === 'INVALID_NAME', JSON.stringify(bad))

// 2. Join remaining
for (let i = 1; i < 3; i += 1) {
  const r = await post(`/api/parchi/rooms/${roomId}/join`, ids[i])
  check(`join player ${i + 1}`, r.status === 200 && r.body.viewer.players.length === i + 1, JSON.stringify(r))
}
const dupeName = await post(`/api/parchi/rooms/${roomId}/join`, { ...identity(6), name: 'P1' })
check('reject duplicate name', dupeName.status === 409 && dupeName.body.code === 'NAME_TAKEN', JSON.stringify(dupeName).slice(0, 200))
const joinFourth = await post(`/api/parchi/rooms/${roomId}/join`, ids[3])
check('join player 4', joinFourth.status === 200 && joinFourth.body.viewer.players.length === 4, JSON.stringify(joinFourth).slice(0, 200))
const fifth = await post(`/api/parchi/rooms/${roomId}/join`, identity(5))
check('reject 5th player', fifth.status === 409 && fifth.body.code === 'ROOM_FULL', JSON.stringify(fifth).slice(0, 200))

// 3. Identity checks
const wrongToken = await post(`/api/parchi/rooms/${roomId}/start`, { playerId: ids[0].playerId, token: 'wrong-token-zzzzzzzzzzz' })
check('wrong token rejected', wrongToken.status === 403 && wrongToken.body.code === 'NOT_A_PLAYER', JSON.stringify(wrongToken))
const nonHostStart = await post(`/api/parchi/rooms/${roomId}/start`, ids[1])
check('non-host cannot start', nonHostStart.status === 403 && nonHostStart.body.code === 'NOT_HOST', JSON.stringify(nonHostStart))

// 4. Theme
const badTheme = await post(`/api/parchi/rooms/${roomId}/theme`, { ...ids[0], themeKey: 'custom', customCategories: ['a', 'a', 'b', 'c'] })
check('reject duplicate custom categories', badTheme.status === 400 && badTheme.body.code === 'INVALID_THEME', JSON.stringify(badTheme))
const goodTheme = await post(`/api/parchi/rooms/${roomId}/theme`, { ...ids[0], themeKey: 'bollywood' })
check('host sets theme', goodTheme.status === 200 && goodTheme.body.viewer.theme.name === 'Bollywood Actors', JSON.stringify(goodTheme))

// 5. Start
const started = await post(`/api/parchi/rooms/${roomId}/start`, ids[0])
check('start game', started.status === 200 && started.body.viewer.status === 'active', JSON.stringify(started).slice(0, 300))
const v0 = started.body.viewer
const openerSeat = v0.turn?.seat
check(
  'opening seat is one of the four players',
  Number.isInteger(openerSeat) && openerSeat >= 0 && openerSeat < 4 && v0.turn.playerId === ids[openerSeat].playerId,
  JSON.stringify(v0.turn),
)
check('no locks at start', v0.you.lockedChitId === null)
check('host hand has 4 chits', v0.you.hand.length === 4)
check('theme lists category points 100-400', JSON.stringify(v0.theme.points) === JSON.stringify([100, 200, 300, 400]), JSON.stringify(v0.theme.points))
check(
  'each hand chit carries its category points',
  v0.you.hand.every((chit) => chit.points === v0.theme.points[chit.category]),
  JSON.stringify(v0.you.hand),
)

// 6. Privacy
const views = await Promise.all(ids.map((id) => get(`/api/parchi/rooms/${roomId}?playerId=${id.playerId}&token=${id.token}`)))
const allHandIds = new Set()
let tokensLeaked = false
for (const v of views) {
  const text = JSON.stringify(v.body)
  if (text.includes('"token"') || text.includes(ids[0].token) || text.includes('"hands"')) tokensLeaked = true
  for (const chit of v.body.viewer.you.hand) allHandIds.add(chit.id)
  check(`player ${v.body.viewer.you.name} sees only own 4 chits`, v.body.viewer.you.hand.length === 4)
}
check('no tokens/hands leaked in viewers', !tokensLeaked)
check('16 unique chits dealt across 4 players', allHandIds.size === 16, `got ${allHandIds.size}`)
const catCounts = [0, 0, 0, 0]
for (const id of allHandIds) catCounts[Number(id.split('-')[0])] += 1
check('4 chits per category', catCounts.every((c) => c === 4), catCounts.join(','))

const spectator = await get(`/api/parchi/rooms/${roomId}`)
check('spectator gets no hand', spectator.body.viewer.you === null && spectator.body.viewer.spectator === true)
const missing = await get('/api/parchi/rooms/ZZZZZZ')
check('unknown room 404', missing.status === 404 && missing.body.code === 'ROOM_NOT_FOUND')

// 7. Turn enforcement + stale + lock rule (the opening seat is random each round)
const hands = views.map((v) => v.body.viewer.you.hand)
const versions = views.map((v) => v.body.viewer.version)
const opener = ids[openerSeat]
const nextSeat = (openerSeat + 1) % 4
const bystanderIndex = [0, 1, 2, 3].find((index) => index !== openerSeat && index !== nextSeat)
const bystander = ids[bystanderIndex]
const outOfTurn = await post(`/api/parchi/rooms/${roomId}/pass`, {
  ...bystander,
  chitId: hands[bystanderIndex][0].id,
  version: versions[bystanderIndex],
})
check('out-of-turn pass rejected', outOfTurn.status === 409 && outOfTurn.body.code === 'NOT_YOUR_TURN', JSON.stringify(outOfTurn))

const stale = await post(`/api/parchi/rooms/${roomId}/pass`, { ...opener, chitId: hands[openerSeat][0].id, version: versions[openerSeat] - 1 })
check('stale version rejected', stale.status === 409 && stale.body.code === 'STALE_STATE')

const notMine = await post(`/api/parchi/rooms/${roomId}/pass`, { ...opener, chitId: hands[nextSeat][0].id, version: versions[openerSeat] })
check('cannot pass chit not in hand', notMine.status === 422 && notMine.body.code === 'CHIT_NOT_IN_HAND')

const passBody = { ...opener, chitId: hands[openerSeat][0].id, version: versions[openerSeat] }
const [c1, c2] = await Promise.all([post(`/api/parchi/rooms/${roomId}/pass`, passBody), post(`/api/parchi/rooms/${roomId}/pass`, passBody)])
const successes = [c1, c2].filter((r) => r.status === 200).length
check('concurrent duplicate pass applied once', successes === 1, `c1=${c1.status} ${c1.body.code} c2=${c2.status} ${c2.body.code}`)
const passWinner = c1.status === 200 ? c1 : c2
const afterPass = passWinner.body.viewer
check('version incremented by 1', afterPass.version === versions[openerSeat] + 1, `v=${afterPass.version} was ${versions[openerSeat]}`)
check('turn moved to the next seat', afterPass.turn.playerId === ids[nextSeat].playerId, JSON.stringify(afterPass.turn))
check('passer hand now 3 chits', afterPass.you.hand.length === 3)

const receiverView = (await get(`/api/parchi/rooms/${roomId}?playerId=${ids[nextSeat].playerId}&token=${ids[nextSeat].token}`)).body.viewer
check('receiver has 5 chits', receiverView.you.hand.length === 5, `got ${receiverView.you.hand.length}`)
check('receiver chit locked', receiverView.you.lockedChitId === passBody.chitId)
const lockedAttempt = await post(`/api/parchi/rooms/${roomId}/pass`, { ...ids[nextSeat], chitId: passBody.chitId, version: receiverView.version })
check('locked chit cannot be passed', lockedAttempt.status === 422 && lockedAttempt.body.code === 'CHIT_LOCKED')

const fourOfAKind = (hand) => {
  const counts = {}
  for (const chit of hand) counts[chit.category] = (counts[chit.category] || 0) + 1
  return Object.values(counts).some((count) => count >= 4)
}
// A five-chit hand can already contain four of a kind, so only assert the rejection when it does not.
let earlyWinner = null
if (!fourOfAKind(receiverView.you.hand)) {
  const badClaim = await post(`/api/parchi/rooms/${roomId}/win`, ids[nextSeat])
  check('invalid win claim rejected', badClaim.status === 422 && badClaim.body.code === 'INVALID_CLAIM', JSON.stringify(badClaim).slice(0, 300))
  check('game still active after invalid claim', badClaim.body.viewer.status === 'active')
} else {
  const goodClaim = await post(`/api/parchi/rooms/${roomId}/win`, ids[nextSeat])
  check('five-chit hand with four of a kind wins', goodClaim.status === 200 && goodClaim.body.viewer.status === 'finished', JSON.stringify(goodClaim).slice(0, 300))
  earlyWinner = goodClaim.body.viewer || null
}

// 8. Finish the round by funnelling one category toward a target player
const creds = Object.fromEntries(ids.map((id) => [id.playerId, id]))
async function refresh(id) {
  const r = await get(`/api/parchi/rooms/${roomId}?playerId=${id.playerId}&token=${id.token}`)
  return r.body.viewer
}

// Each player hoards their most common category, passes everything else, and claims as soon as a hand is four of a kind.
const initialViews = await Promise.all(ids.map((id) => refresh(id)))
const preferred = {}
for (const view of initialViews) {
  const counts = [0, 0, 0, 0]
  for (const chit of view.you.hand) counts[chit.category] += 1
  preferred[view.you.id] = counts.indexOf(Math.max(...counts))
}
console.log('preferred categories', JSON.stringify(initialViews.map((view) => [view.you.name, preferred[view.you.id]])))

let finished = Boolean(earlyWinner)
let lastViewer = earlyWinner
for (let step = 0; step < 600 && !finished; step += 1) {
  for (const id of ids) {
    const view = await refresh(id)
    lastViewer = view
    if (view.status === 'finished') { finished = true; break }
    const hand = view.you.hand
    if (fourOfAKind(hand)) {
      const claimRes = await post(`/api/parchi/rooms/${roomId}/win`, id)
      check('valid win claim accepted', claimRes.status === 200 && claimRes.body.viewer.status === 'finished', JSON.stringify(claimRes).slice(0, 300))
      if (claimRes.status === 200) {
        finished = true
        lastViewer = claimRes.body.viewer
      }
      break
    }
  }
  if (finished) break

  const turnView = await refresh(creds[lastViewer.turn.playerId])
  const eligible = turnView.you.hand.filter((chit) => chit.id !== turnView.you.lockedChitId)
  if (eligible.length === 0) { check('eligible chit exists', false); break }
  const keep = preferred[turnView.you.id]
  const chosen = eligible.find((chit) => chit.category !== keep) || eligible[0]
  const passRes = await post(`/api/parchi/rooms/${roomId}/pass`, { ...creds[turnView.you.id], chitId: chosen.id, version: turnView.version })
  if (passRes.status !== 200) {
    console.log('unexpected pass failure', passRes.status, passRes.body.code, passRes.body.message)
    break
  }
}
check('round reached a winner', finished, `state=${lastViewer?.status} round=${lastViewer?.round}`)
if (finished) {
  const winnerId = lastViewer.winner.id
  const expectedPoints = [100, 200, 300, 400][lastViewer.winner.category]
  check('winner is awarded their category points', lastViewer.winner.points === expectedPoints, JSON.stringify(lastViewer.winner))
  check(
    'win event carries the awarded points',
    (lastViewer.events || []).some((event) => event.type === 'win' && event.points === expectedPoints),
    JSON.stringify(lastViewer.events?.slice(-3)),
  )
  const lb1 = await get(`/api/parchi/leaderboard?playerId=${winnerId}`)
  const winnerStats = lb1.body.players.find((p) => p.id === winnerId)
  check(
    'winner recorded on leaderboard with category points',
    winnerStats && winnerStats.wins >= 1 && winnerStats.points === expectedPoints,
    JSON.stringify(winnerStats),
  )
  check('winner rank returned', Number.isInteger(lb1.body.yourRank) && lb1.body.yourRank >= 1, JSON.stringify(lb1.body.yourRank))
  const gamePlayers = lb1.body.players.filter((p) => p.id.startsWith('player-') && p.id.endsWith(stamp))
  check('all four players got the game counted', gamePlayers.length === 4 && gamePlayers.every((p) => p.gamesPlayed === 1), JSON.stringify(gamePlayers.map((p) => [p.name, p.gamesPlayed])))
  check(
    'only the winner scored points',
    gamePlayers.filter((p) => p.points > 0).length === 1,
    JSON.stringify(gamePlayers.map((p) => [p.name, p.points])),
  )
  const afterFinish = await post(`/api/parchi/rooms/${roomId}/pass`, { ...creds[winnerId], chitId: 'x', version: lastViewer.version })
  check('no pass actions after finish', afterFinish.status === 409, JSON.stringify(afterFinish))
  const rematchRes = await post(`/api/parchi/rooms/${roomId}/rematch`, ids[0])
  check('host rematch starts new round', rematchRes.status === 200 && rematchRes.body.viewer.status === 'active' && rematchRes.body.viewer.round === 2, JSON.stringify(rematchRes).slice(0, 200))
  check('rematch clears winner', rematchRes.body.viewer.winner === null)
  check(
    'rematch starts with the previous winner',
    rematchRes.body.viewer.turn?.playerId === winnerId,
    JSON.stringify({ turn: rematchRes.body.viewer.turn, winnerId }),
  )
  const nonHostRematch = await post(`/api/parchi/rooms/${roomId}/rematch`, ids[1])
  check('non-host cannot rematch', nonHostRematch.status === 403)
}

console.log(failures === 0 ? '\nALL API CHECKS PASSED' : `\n${failures} CHECK(S) FAILED`)
process.exit(failures === 0 ? 0 : 1)
