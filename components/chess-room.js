'use client'
import { Chess } from 'chess.js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Check, Copy, Flag, Handshake, RotateCcw, ShieldAlert, Volume2, VolumeX } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { isMuted, sound, toggleMute } from '@/lib/soundManager'

const PIECES = { w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' }, b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' } }
const PIECE_NAMES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const TERMINAL_STATUSES = ['checkmate', 'draw', 'resigned', 'abandoned']

function announceResult(announcedRef, resultStatus, fenValue, winnerColor, playerColor) {
  const resultKey = `${resultStatus}:${fenValue}`
  if (announcedRef.current === resultKey) return
  announcedRef.current = resultKey
  sound[playerColor === winnerColor ? 'win' : 'lose']?.()
}

function restorePosition(fenValue, moveHistory) {
  const replayedGame = new Chess()
  try {
    for (const move of moveHistory || []) {
      replayedGame.move(move.san || { from: move.from, to: move.to, promotion: move.promotion })
    }
    if (replayedGame.fen() === fenValue) return replayedGame
  } catch {}

  const loadedGame = new Chess()
  loadedGame.load(fenValue)
  return loadedGame
}

function extendsMoveLine(incomingHistory, currentHistory) {
  if (incomingHistory.length < currentHistory.length) return false
  return currentHistory.every((move, index) => {
    const incomingMove = incomingHistory[index]
    return incomingMove && move.from === incomingMove.from && move.to === incomingMove.to && (move.promotion || null) === (incomingMove.promotion || null)
  })
}

export default function ChessRoom() {
  const { roomId: rawRoomId } = useParams()
  const roomId = String(rawRoomId || '').toUpperCase()
  const router = useRouter()
  const [identity, setIdentity] = useState(null)
  const [players, setPlayers] = useState({ white: '', black: '' })
  const [fen, setFen] = useState('')
  const [history, setHistory] = useState([])
  const historyRef = useRef([])
  const [selected, setSelected] = useState(null)
  const [promotion, setPromotion] = useState(null)
  const [status, setStatus] = useState('connecting')
  const [message, setMessage] = useState('Connecting to the room…')
  const [drawOfferBy, setDrawOfferBy] = useState(null)
  const [copied, setCopied] = useState(false)
  const [muted, setMuted] = useState(isMuted)
  const [captureNotice, setCaptureNotice] = useState(null)
  const captureTimerRef = useRef(null)
  const gameRef = useRef(new Chess())
  const channelRef = useRef(null)
  const roleRef = useRef(null)
  const idRef = useRef(null)
  const nameRef = useRef(null)
  const announcedResultRef = useRef(null)
  const terminalRef = useRef(false)

  const myColor = identity?.color
  const isWhiteView = myColor !== 'black'
  const currentFen = fen || gameRef.current.fen()
  const turn = currentFen.split(' ')[1] === 'w' ? 'white' : 'black'
  const terminal = ['checkmate', 'draw', 'resigned', 'abandoned'].includes(status)
  const legalTargets = useMemo(() => {
    if (!selected) return []
    return gameRef.current.moves({ square: selected, verbose: true }).map(move => move.to)
  }, [selected, fen])

  const showCaptureNotice = useCallback((move) => {
    if (!move?.captured) return
    window.clearTimeout(captureTimerRef.current)
    const capturingColor = move.color === 'w' ? 'white' : 'black'
    const isCapturer = roleRef.current === capturingColor
    if (move.captured === 'q') sound[isCapturer ? 'queenCaptureWin' : 'queenCaptureLoss']?.()
    else {
      sound[`capture_${move.captured}`]?.()
      if (Math.random() < 0.3) sound.captureVoice?.(PIECE_NAMES[move.captured])
    }
    setCaptureNotice({ id: `${Date.now()}-${Math.random()}`, san: move.san, piece: PIECES[move.color === 'w' ? 'b' : 'w'][move.captured], name: PIECE_NAMES[move.captured], image: `/capture-${PIECE_NAMES[move.captured]}.png`, isCapturer })
    captureTimerRef.current = window.setTimeout(() => setCaptureNotice(null), 2850)
  }, [])

  useEffect(() => () => window.clearTimeout(captureTimerRef.current), [])

  const publishState = useCallback((nextStatus, eventMessage) => {
    const chess = gameRef.current
    const finalStatus = nextStatus || (chess.isCheckmate() ? 'checkmate' : chess.isDraw() ? 'draw' : 'active')
    setFen(chess.fen())
    setHistory(historyRef.current)
    setStatus(finalStatus)
    terminalRef.current = TERMINAL_STATUSES.includes(finalStatus)
    if (eventMessage) setMessage(eventMessage)
    if (finalStatus === 'checkmate') {
      const winnerColor = chess.turn() === 'w' ? 'black' : 'white'
      announceResult(announcedResultRef, finalStatus, chess.fen(), winnerColor, roleRef.current)
    }
    channelRef.current?.send({ type: 'broadcast', event: 'game_state', payload: { fen: chess.fen(), history: historyRef.current, status: finalStatus, message: eventMessage || '', drawOfferBy: null } })
    setDrawOfferBy(null)
    channelRef.current?.track({ playerId: idRef.current, playerName: nameRef.current, color: roleRef.current, fen: chess.fen(), history: historyRef.current, status: finalStatus, drawOfferBy: null })
  }, [])

  useEffect(() => {
    if (!roomId || typeof window === 'undefined') return
    const role = sessionStorage.getItem(`chessRole-${roomId}`)
    const playerId = sessionStorage.getItem('chessPlayerId')
    const playerName = sessionStorage.getItem('chessPlayerName')
    if (!role || !playerId || !playerName) { router.replace('/chess'); return }
    roleRef.current = role
    idRef.current = playerId
    nameRef.current = playerName
    setIdentity({ color: role, id: playerId, name: playerName })

    const channel = supabase.channel(`chess-room-${roomId}`, { config: { broadcast: { self: false }, presence: { key: playerId } } })
    channelRef.current = channel
    let didSetup = false

    function setupPresence() {
      if (didSetup) return
      const presence = channel.presenceState()
      const entries = Object.values(presence).flat()
      const host = entries.find(player => player.color === 'white')
      const guest = entries.find(player => player.color === 'black')
      if (role === 'white') {
        if (host && host.playerId !== playerId) { setStatus('error'); setMessage('A white player is already connected for this room.'); return }
        didSetup = true
        const recoveredState = [host, guest].filter(Boolean).sort((a, b) => (b.history?.length || 0) - (a.history?.length || 0))[0]
        const completedStatus = TERMINAL_STATUSES.includes(recoveredState?.status) ? recoveredState.status : null
        terminalRef.current = Boolean(completedStatus)
        if (recoveredState?.fen) { try { gameRef.current = restorePosition(recoveredState.fen, recoveredState.history || []); historyRef.current = recoveredState.history || []; setFen(recoveredState.fen); setHistory(historyRef.current) } catch {} }
        else { historyRef.current = []; setFen(gameRef.current.fen()) }
        const resumedStatus = completedStatus || (guest ? 'active' : recoveredState?.status || 'waiting')
        setStatus(resumedStatus)
        setPlayers({ white: playerName, black: guest?.playerName || '' })
        const turnMessage = `${gameRef.current.turn() === 'w' ? 'White' : 'Black'} to move.`
        setMessage(guest ? `Your opponent is connected. ${turnMessage}` : 'Room is ready. Share the ID to invite a player as Black.')
        channel.track({ playerId, playerName, color: 'white', fen: gameRef.current.fen(), history: gameRef.current.history({ verbose: true }), status: resumedStatus })
        if (guest) channel.send({ type: 'broadcast', event: 'game_state', payload: { fen: gameRef.current.fen(), history: gameRef.current.history({ verbose: true }), status: resumedStatus, message: `Both players are connected. ${turnMessage}` } })
      } else {
        if (!host) { setStatus('error'); setMessage('This room is not available. Check the ID or ask the host to create a new room.'); return }
        if (guest && guest.playerId !== playerId) { setStatus('error'); setMessage('This room already has two players.'); return }
        didSetup = true
        const guestState = guest?.history?.length > (host.history?.length || 0) ? guest : host
        if (guestState.fen) { try { gameRef.current = restorePosition(guestState.fen, guestState.history || []); historyRef.current = guestState.history || []; setFen(guestState.fen); setHistory(historyRef.current) } catch {} }
        setPlayers({ white: host.playerName || 'White', black: playerName })
        const completedStatus = TERMINAL_STATUSES.includes(guestState.status) ? guestState.status : 'active'
        terminalRef.current = TERMINAL_STATUSES.includes(completedStatus)
        setStatus(completedStatus)
        setMessage('Connected as Black. White moves first.')
        channel.track({ playerId, playerName, color: 'black', fen: guestState.fen || gameRef.current.fen(), history: guestState.history || [], status: completedStatus })
        channel.send({ type: 'broadcast', event: 'player_joined', payload: { playerId, playerName } })
        channel.send({ type: 'broadcast', event: 'game_state', payload: { fen: guestState.fen || gameRef.current.fen(), history: guestState.history || [], status: completedStatus, message: 'Both players are connected. White moves first.' } })
      }
    }

    channel.on('presence', { event: 'sync' }, () => {
      setupPresence()
      const syncedPlayers = Object.values(channel.presenceState()).flat()
      const syncedWhite = syncedPlayers.find(player => player.color === 'white')
      const syncedBlack = syncedPlayers.find(player => player.color === 'black')
      if (syncedWhite && syncedBlack) {
        setPlayers({ white: syncedWhite.playerName, black: syncedBlack.playerName })
        setMessage(current => current.includes('disconnected') ? 'Your opponent reconnected. The latest shared position is available.' : current)
      }
    })
    channel.on('presence', { event: 'join' }, ({ newPresences }) => {
      const joined = newPresences.find(player => player.color === 'black')
      if (joined) { setPlayers(prev => ({ ...prev, black: joined.playerName })); if (role === 'white' && !terminalRef.current) { setStatus('active'); setMessage(`${joined.playerName} joined. White to move.`) } }
    })
    channel.on('presence', { event: 'leave' }, ({ leftPresences }) => {
      const left = leftPresences.find(player => player.playerId !== playerId)
      if (left) { setMessage(`${left.playerName || 'Your opponent'} disconnected. They may reconnect while the room remains open.`); setPlayers(prev => ({ ...prev, [left.color]: '' })) }
    })
    channel.on('broadcast', { event: 'player_joined' }, ({ payload }) => { setPlayers(prev => ({ ...prev, black: payload.playerName })); if (!terminalRef.current) { setStatus('active'); setMessage(`${payload.playerName} joined. White to move.`) } })
    channel.on('broadcast', { event: 'game_state' }, ({ payload }) => {
      if (!payload?.fen) return
      const incomingStatus = payload.status || 'active'
      if (terminalRef.current && !TERMINAL_STATUSES.includes(incomingStatus)) return
      try {
        const incomingHistory = payload.history || []
        if (!extendsMoveLine(incomingHistory, historyRef.current)) return
        const previousMoveCount = historyRef.current.length
        gameRef.current = restorePosition(payload.fen, incomingHistory)
        historyRef.current = incomingHistory
        if (incomingHistory.length > previousMoveCount) {
          const incomingMove = incomingHistory[incomingHistory.length - 1]
          if (incomingMove?.captured) showCaptureNotice(incomingMove)
          else sound.move?.()
        }
        if (payload.status === 'checkmate') {
          const winnerColor = payload.fen.split(' ')[1] === 'w' ? 'black' : 'white'
          announceResult(announcedResultRef, payload.status, payload.fen, winnerColor, roleRef.current)
        }
        setFen(payload.fen)
        setHistory(incomingHistory)
        terminalRef.current = TERMINAL_STATUSES.includes(incomingStatus)
        setStatus(incomingStatus)
        setMessage(payload.message || '')
        setDrawOfferBy(payload.drawOfferBy || null)
        channel.track({ playerId, playerName, color: role, fen: payload.fen, history: incomingHistory, status: payload.status || 'active', drawOfferBy: payload.drawOfferBy || null })
      } catch { setMessage('Received an invalid game update. Please reconnect to the room.') }
    })
    channel.on('broadcast', { event: 'draw_offer' }, ({ payload }) => { setDrawOfferBy(payload.playerId); setMessage(`${payload.playerName} offered a draw.`) })
    channel.on('broadcast', { event: 'draw_declined' }, () => { setDrawOfferBy(null); setMessage('Draw offer declined. The game continues.') })
    channel.on('broadcast', { event: 'resign' }, ({ payload }) => {
      const winnerColor = payload.color === 'white' ? 'black' : 'white'
      announceResult(announcedResultRef, 'resigned', gameRef.current.fen(), winnerColor, roleRef.current)
      terminalRef.current = true
      setStatus('resigned')
      setMessage(`${payload.playerName} resigned. ${winnerColor === 'white' ? 'White' : 'Black'} wins.`)
    })
    channel.subscribe(async subscriptionStatus => {
      if (subscriptionStatus === 'SUBSCRIBED') {
        setStatus('connecting')
        setupPresence()
        if (!didSetup && role === 'white') {
          didSetup = true
          setStatus('waiting')
          setFen(gameRef.current.fen())
          setPlayers({ white: playerName, black: '' })
          setMessage('Room is ready. Share the ID to invite a player as Black.')
          await channel.track({ playerId, playerName, color: 'white', fen: gameRef.current.fen(), history: [], status: 'waiting' })
        }
      }
    })
    return () => { channel.unsubscribe(); channelRef.current = null }
  }, [roomId, router, showCaptureNotice])

  function playMove(from, to, promotionPiece = null) {
    if (status !== 'active' || terminal || !myColor || turn !== myColor) return
    const chess = gameRef.current
    const piece = chess.get(from)
    if (!piece || piece.color !== (myColor === 'white' ? 'w' : 'b')) return
    const candidates = chess.moves({ square: from, verbose: true }).filter(move => move.to === to)
    if (!candidates.length) return
    if (candidates.some(move => move.promotion) && !promotionPiece) { setPromotion({ from, to }); return }
    try {
      const playedMove = chess.move({ from, to, promotion: promotionPiece })
      historyRef.current = [...historyRef.current, playedMove]
      if (playedMove.captured) showCaptureNotice(playedMove)
      else sound.move?.()
      setSelected(null)
      setPromotion(null)
      publishState(undefined, chess.isCheckmate() ? `${myColor === 'white' ? 'White' : 'Black'} delivered checkmate.` : chess.isDraw() ? 'The game ended in a draw.' : chess.isCheck() ? `${chess.turn() === 'w' ? 'White' : 'Black'} is in check.` : '')
    } catch { setMessage('That move is not legal.') }
  }

  function selectSquare(square) {
    if (status !== 'active' || terminal || turn !== myColor) return
    const piece = gameRef.current.get(square)
    if (selected && legalTargets.includes(square)) { playMove(selected, square); return }
    if (piece && piece.color === (myColor === 'white' ? 'w' : 'b')) setSelected(square)
    else setSelected(null)
  }

  function resign() {
    if (status !== 'active') return
    channelRef.current?.send({ type: 'broadcast', event: 'resign', payload: { playerName: identity.name, color: myColor } })
    announceResult(announcedResultRef, 'resigned', gameRef.current.fen(), myColor === 'white' ? 'black' : 'white', myColor)
    terminalRef.current = true
    setStatus('resigned')
    setMessage(`You resigned. ${myColor === 'white' ? 'Black' : 'White'} wins.`)
  }

  function offerDraw() {
    if (status !== 'active') return
    setDrawOfferBy(myColor)
    channelRef.current?.send({ type: 'broadcast', event: 'draw_offer', payload: { playerId: identity.id, playerName: identity.name } })
    setMessage('Draw offer sent. Waiting for your opponent.')
  }

  function respondDraw(accept) {
    if (accept) publishState('draw', 'Draw agreed. The match is complete.')
    else { setDrawOfferBy(null); setMessage('Draw offer declined. The game continues.'); channelRef.current?.send({ type: 'broadcast', event: 'draw_declined', payload: {} }) }
  }

  async function copyRoomId() {
    try { await navigator.clipboard.writeText(roomId); setCopied(true); window.setTimeout(() => setCopied(false), 1600) } catch { setMessage('Clipboard access is unavailable. Copy the room ID manually.') }
  }

  const squares = useMemo(() => {
    const files = isWhiteView ? 'abcdefgh'.split('') : 'hgfedcba'.split('')
    const ranks = isWhiteView ? '87654321'.split('') : '12345678'.split('')
    return ranks.flatMap((rank, row) => files.map((file, col) => ({ square: `${file}${rank}`, row, col })))
  }, [isWhiteView])
  const lastMove = history.at(-1)
  const inCheck = gameRef.current.isCheck()
  const kingSquare = inCheck ? squares.find(item => { const p = gameRef.current.get(item.square); return p?.type === 'k' && p.color === gameRef.current.turn() })?.square : null
  const myName = identity?.name || 'You'
  const opponentName = myColor === 'white' ? players.black || 'Waiting for challenger' : players.white || 'Opponent'
  const winnerText = status === 'checkmate' ? `${turn === 'white' ? 'Black' : 'White'} wins by checkmate` : status === 'draw' ? 'Game drawn' : status === 'resigned' ? message : ''

  return <main className="chess-room min-h-screen px-4 py-5 text-white sm:px-7 sm:py-8">
    <div className="mx-auto max-w-6xl">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4"><Link href="/chess" className="inline-flex items-center gap-2 font-mono text-xs tracking-widest text-white/65 transition hover:text-neon-blue"><ArrowLeft className="size-4" /> CHESS LOBBY</Link><div className="flex items-center gap-2"><button type="button" onClick={() => { const nextMuted = toggleMute(); setMuted(nextMuted) }} aria-label={muted ? 'Turn game sounds on' : 'Mute game sounds'} aria-pressed={!muted} className="inline-flex size-10 items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-white/70 transition hover:border-neon-blue/40 hover:text-white">{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button><button onClick={copyRoomId} className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 font-mono text-xs tracking-widest text-white/75 transition hover:border-neon-blue/40 hover:text-white"><span>ROOM {roomId}</span>{copied ? <Check className="size-4 text-neon-green" /> : <Copy className="size-4" />}</button></div></header>
      {status === 'error' ? <section className="mx-auto max-w-xl rounded-2xl border border-rose-400/20 bg-rose-400/[0.05] p-8 text-center"><ShieldAlert className="mx-auto size-9 text-rose-300" /><h1 className="mt-4 font-display text-2xl font-bold">Room unavailable</h1><p className="mt-2 text-white/55">{message}</p><Link href="/chess" className="mt-6 inline-flex rounded-xl bg-neon-blue px-5 py-3 font-display text-xs font-bold text-[#041019]">BACK TO LOBBY</Link></section> : <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section className="mx-auto w-full max-w-[680px]">
          <div className="mb-3 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3"><div><p className="font-mono text-[10px] tracking-[0.17em] text-white/35">{myColor === 'white' ? 'BLACK' : 'WHITE'} · OPPONENT</p><p className="mt-1 font-display font-semibold">{opponentName}</p></div><span className={`rounded-full px-3 py-1 font-mono text-[10px] tracking-wider ${status === 'active' ? 'bg-neon-green/10 text-neon-green' : 'bg-white/[0.06] text-white/45'}`}>{status === 'active' ? 'CONNECTED' : status === 'waiting' ? 'WAITING' : status.toUpperCase()}</span></div>
          <div className="chess-board" role="grid" aria-label="Chess board">
            {squares.map(({ square, row, col }) => { const piece = gameRef.current.get(square); const light = (row + col) % 2 === 1; const isLegal = legalTargets.includes(square); const isLast = lastMove && (lastMove.from === square || lastMove.to === square); const isKingCheck = kingSquare === square; return <button key={square} type="button" role="gridcell" aria-label={`${square}${piece ? ` ${piece.color === 'w' ? 'White' : 'Black'} ${PIECE_NAMES[piece.type]}` : ''}${isLegal ? ', legal move' : ''}`} onClick={() => selectSquare(square)} className={`chess-square ${light ? 'square-light' : 'square-dark'} ${selected === square ? 'square-selected' : ''} ${isLast ? 'square-last' : ''} ${isKingCheck ? 'square-check' : ''}`}><span aria-hidden="true" className={`chess-piece ${piece?.color === 'w' ? 'piece-white' : 'piece-black'} ${piece && lastMove?.to === square ? 'chess-piece-arrive' : ''}`}>{piece ? PIECES[piece.color][piece.type] : ''}</span>{isLegal && <span className={`move-indicator ${piece ? 'move-capture' : ''}`} aria-hidden="true" />}{col === 0 && <span className="board-coordinate coordinate-rank" aria-hidden="true">{square[1]}</span>}{row === 7 && <span className="board-coordinate coordinate-file" aria-hidden="true">{square[0]}</span>}</button> })}
            {captureNotice && <div key={captureNotice.id} className={`capture-impact ${captureNotice.name === 'queen' ? 'capture-impact-queen' : ''}`} role="status" aria-live="polite"><img src={captureNotice.image} alt="" className="capture-impact-image" /><div className="capture-impact-copy"><p>{captureNotice.name === 'queen' ? (captureNotice.isCapturer ? 'QUEEN CAPTURED' : 'YOUR QUEEN FELL') : 'PIECE CAPTURED'}</p><span>{captureNotice.san} · {captureNotice.name}</span></div></div>}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3"><div><p className="font-mono text-[10px] tracking-[0.17em] text-white/35">{myColor === 'white' ? 'WHITE' : 'BLACK'} · YOU</p><p className="mt-1 font-display font-semibold">{myName}</p></div><span className="font-mono text-[10px] tracking-widest text-neon-blue">{status === 'active' ? turn === myColor ? 'YOUR TURN' : 'OPPONENT’S TURN' : status.toUpperCase()}</span></div>
        </section>
        <aside className="flex flex-col gap-4">
          <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><div className="flex items-center justify-between"><h1 className="font-display text-lg font-bold">Match status</h1><span className={`size-2 rounded-full ${status === 'active' ? 'bg-neon-green' : status === 'waiting' ? 'bg-amber-300' : 'bg-white/30'}`} /></div><p aria-live="polite" className="mt-3 min-h-12 text-sm leading-relaxed text-white/60">{winnerText || message || (status === 'active' ? inCheck ? 'Check!' : `${turn === 'white' ? 'White' : 'Black'} to move.` : 'Preparing match…')}</p>{status === 'active' && inCheck && <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-amber-300"><ShieldAlert className="size-4" /> Check</p>}{status === 'waiting' && <p className="mt-3 font-mono text-[10px] leading-relaxed text-white/35">Send the room ID to a friend. They will play as Black.</p>}{status === 'active' && <div className="mt-5 flex flex-col gap-2"><button onClick={offerDraw} disabled={Boolean(drawOfferBy)} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm text-white/75 transition hover:border-white/25 disabled:opacity-40"><Handshake className="size-4" /> Offer draw</button><button onClick={resign} className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-400/20 px-4 py-3 text-sm text-rose-200/80 transition hover:bg-rose-400/10"><Flag className="size-4" /> Resign</button></div>}{drawOfferBy && drawOfferBy !== myColor && status === 'active' && <div className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-3"><p className="text-sm text-amber-100">Opponent offers a draw</p><div className="mt-3 flex gap-2"><button onClick={() => respondDraw(true)} className="flex-1 rounded-lg bg-neon-green/90 py-2 text-xs font-bold text-black">ACCEPT</button><button onClick={() => respondDraw(false)} className="flex-1 rounded-lg border border-white/10 py-2 text-xs text-white/70">DECLINE</button></div></div>}{drawOfferBy === myColor && <p className="mt-3 text-xs text-white/40">Draw offer sent to opponent.</p>}{terminal && <Link href="/chess" className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-neon-blue px-4 py-3 font-display text-xs font-bold text-[#041019]"><RotateCcw className="size-4" /> RETURN TO LOBBY</Link>}</section>
          <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><div className="mb-4 flex items-center justify-between"><h2 className="font-display text-sm font-bold">Move history</h2><span className="font-mono text-[10px] text-white/35">{history.length} PLIES</span></div><div className="move-history max-h-64 overflow-y-auto" aria-label="Move history">{history.length === 0 ? <p className="py-8 text-center text-sm text-white/35">Moves will appear here</p> : <ol className="grid grid-cols-[32px_1fr_1fr] gap-x-2 gap-y-1 font-mono text-xs">{Array.from({ length: Math.ceil(history.length / 2) }, (_, index) => <li key={index} className="contents"><span className="py-1 text-white/30">{index + 1}.</span><span className="rounded px-2 py-1 text-white/75">{history[index * 2]?.san}</span><span className="rounded px-2 py-1 text-white/75">{history[index * 2 + 1]?.san || ''}</span></li>)}</ol>}</div></section>
          <p className="px-1 font-mono text-[9px] leading-relaxed text-white/25">Realtime room uses transient broadcast and presence. Disconnecting both players ends recovery; moves are not saved to a database.</p>
        </aside>
      </div>}
      {promotion && <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="promotion-title"><div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#10151f] p-6"><h2 id="promotion-title" className="font-display text-lg font-bold">Promote pawn</h2><p className="mt-1 text-sm text-white/50">Choose a piece for your pawn.</p><div className="mt-5 grid grid-cols-4 gap-2">{['q', 'r', 'b', 'n'].map(piece => <button key={piece} onClick={() => playMove(promotion.from, promotion.to, piece)} className="rounded-xl border border-white/10 py-3 text-4xl hover:border-neon-blue/60" aria-label={`Promote to ${piece}`}>{PIECES[myColor === 'white' ? 'w' : 'b'][piece]}</button>)}</div></div></div>}
    </div>
  </main>
}
