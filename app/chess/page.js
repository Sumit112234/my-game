'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, Copy, Crown, KeyRound, Plus, Swords } from 'lucide-react'

function playerIdentity(name, role, code) {
  const id = sessionStorage.getItem('chessPlayerId') || (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`)
  sessionStorage.setItem('chessPlayerId', id)
  sessionStorage.setItem('chessPlayerName', name.trim())
  sessionStorage.setItem(`chessRole-${code}`, role)
  return id
}

export default function ChessLobby() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [mode, setMode] = useState(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  function createRoom() {
    if (!name.trim()) { setError('Add your name before creating a room.'); return }
    const code = Math.random().toString(36).slice(2, 8).toUpperCase()
    playerIdentity(name, 'white', code)
    router.push(`/chess/${code}`)
  }

  function joinRoom() {
    const code = roomCode.trim().toUpperCase()
    if (!name.trim()) { setError('Add your name before joining a room.'); return }
    if (!/^[A-Z0-9]{6}$/.test(code)) { setError('Enter a valid six-character room ID.'); return }
    playerIdentity(name, 'black', code)
    router.push(`/chess/${code}`)
  }

  return <main className="chess-lobby min-h-screen px-5 py-7 text-white sm:px-8 sm:py-10">
    <div className="mx-auto max-w-5xl">
      <Link href="/" className="inline-flex items-center gap-2 font-mono text-xs tracking-widest text-white/45 transition-colors hover:text-neon-green"><ArrowLeft className="size-4" /> GAME HUB</Link>
      <header className="mb-10 mt-12 text-center sm:mb-14"><div className="mx-auto mb-5 grid size-16 place-items-center rounded-2xl border border-neon-blue/30 bg-neon-blue/10 text-neon-blue"><Crown className="size-8" /></div><p className="font-mono text-[10px] tracking-[0.26em] text-neon-blue/70">REAL-TIME STRATEGY</p><h1 className="mt-3 font-display text-4xl font-black tracking-tight sm:text-5xl">Chess <span className="text-neon-blue">Master</span></h1><p className="mx-auto mt-4 max-w-lg text-white/50">Challenge a friend to a private match. White moves first.</p></header>
      <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
        <button onClick={() => { setMode('create'); setError('') }} className={`lobby-choice ${mode === 'create' ? 'lobby-choice-active' : ''} rounded-2xl border p-6 text-left transition-all sm:p-8`}><span className="grid size-12 place-items-center rounded-xl bg-neon-green/10 text-neon-green"><Plus className="size-6" /></span><span className="mt-7 block font-display text-xl font-bold">Create room</span><span className="mt-2 block text-sm leading-relaxed text-white/45">Start a new match as White and invite a friend with your room ID.</span></button>
        <button onClick={() => { setMode('join'); setError('') }} className={`lobby-choice ${mode === 'join' ? 'lobby-choice-active' : ''} rounded-2xl border p-6 text-left transition-all sm:p-8`}><span className="grid size-12 place-items-center rounded-xl bg-neon-blue/10 text-neon-blue"><KeyRound className="size-6" /></span><span className="mt-7 block font-display text-xl font-bold">Join room</span><span className="mt-2 block text-sm leading-relaxed text-white/45">Enter a room ID to take Black and play your next move.</span></button>
      </div>
      {mode && <section className="lobby-panel mx-auto mt-5 max-w-3xl rounded-2xl border p-6 sm:p-8" aria-label={mode === 'create' ? 'Create a chess room' : 'Join a chess room'}>
        <label htmlFor="chess-name" className="mb-2 block font-mono text-[10px] tracking-[0.18em] text-white/55">YOUR PLAYER NAME</label><input id="chess-name" value={name} maxLength={20} onChange={e => { setName(e.target.value); setError('') }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) (mode === 'create' ? createRoom() : joinRoom()) }} placeholder="e.g. KnightRider" className="chess-input w-full rounded-xl px-4 py-3 text-base" autoComplete="nickname" />
        {mode === 'join' && <><label htmlFor="room-id" className="mb-2 mt-5 block font-mono text-[10px] tracking-[0.18em] text-white/55">ROOM ID</label><input id="room-id" value={roomCode} maxLength={6} onChange={e => { setRoomCode(e.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase()); setError('') }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) joinRoom() }} placeholder="ABC123" className="chess-input w-full rounded-xl px-4 py-3 font-mono text-lg uppercase tracking-[0.2em]" autoComplete="off" />
        </>}
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        <button onClick={mode === 'create' ? createRoom : joinRoom} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-neon-blue px-5 py-3.5 font-display text-xs font-bold tracking-[0.12em] text-[#041019] transition hover:brightness-110">{mode === 'create' ? <><Crown className="size-4" /> CREATE PRIVATE MATCH</> : <><Swords className="size-4" /> JOIN MATCH</>}</button>
      </section>}
      <p className="mx-auto mt-8 max-w-2xl text-center font-mono text-[10px] leading-relaxed text-white/30">Room state is shared over Supabase Realtime. In this no-migration setup, matches are temporary and cannot be restored after both players disconnect.</p>
    </div>
  </main>
}
