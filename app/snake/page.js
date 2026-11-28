'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { generateRoomCode, generateId } from '@/lib/gameLogic'

const TIMER_OPTIONS = [30, 60, 90, 120, 180]

export default function SnakeLobby() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [mode, setMode] = useState(null)
  const [error, setError] = useState('')
  const [gameDuration, setGameDuration] = useState(60)

  function handleCreate() {
    if (!name.trim()) { setError('Enter your name first'); return }
    const roomId = generateRoomCode()
    sessionStorage.setItem('playerName', name.trim())
    sessionStorage.setItem('playerId', generateId())
    sessionStorage.setItem('gameDuration', String(gameDuration))
    sessionStorage.setItem('isHost', 'true')
    router.push(`/game/${roomId}`)
  }

  function handleJoin() {
    if (!name.trim()) { setError('Enter your name first'); return }
    if (!roomCode.trim()) { setError('Enter a room code'); return }
    sessionStorage.setItem('playerName', name.trim())
    sessionStorage.setItem('playerId', generateId())
    sessionStorage.removeItem('isHost')
    router.push(`/game/${roomCode.trim().toUpperCase()}`)
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-neon-green/5 rounded-full blur-3xl animate-pulse-glow" />
        <div className="absolute bottom-1/4 right-1/4 w-64 h-64 bg-neon-blue/5 rounded-full blur-3xl animate-pulse-glow" />
      </div>
      <a href="/" className="absolute top-6 left-6 font-mono text-sm text-white/50 hover:text-neon-green">← ALL GAMES</a>
      <header className="mb-10 text-center animate-fade-up">
        <div className="flex items-center justify-center gap-2"><span className="text-5xl md:text-7xl font-display font-black neon-green tracking-wider">SNAKE</span><span className="text-5xl md:text-7xl font-display font-black text-white/20">.IO</span></div>
        <p className="font-mono text-neon-green/60 tracking-widest text-sm">MULTIPLAYER ARENA v2.0</p>
      </header>
      <section className="w-full max-w-md glass neon-border-green rounded-2xl p-8 relative animate-bounce-in">
        <div className="absolute -top-px left-8 right-8 h-px bg-gradient-to-r from-transparent via-neon-green to-transparent" />
        {error && <p role="alert" className="mb-4 p-3 rounded-lg border border-neon-pink/50 bg-neon-pink/10 text-neon-pink font-mono text-sm">{error}</p>}
        <label className="block font-display text-xs tracking-widest text-neon-green/70 mb-2" htmlFor="snake-name">PLAYER NAME</label>
        <input id="snake-name" className="input-neon w-full px-4 py-3 rounded-lg text-lg mb-6" placeholder="ENTER_NAME" value={name} maxLength={16} onChange={e => { setName(e.target.value); setError('') }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) (mode === 'join' ? handleJoin() : handleCreate()) }} />
        {!mode && <div className="grid grid-cols-2 gap-4"><button onClick={() => setMode('create')} className="btn-neon py-4 rounded-xl text-sm neon-border-green bg-neon-green/10 text-neon-green hover:bg-neon-green/20">＋ CREATE ROOM</button><button onClick={() => setMode('join')} className="btn-neon py-4 rounded-xl text-sm neon-border-blue bg-neon-blue/10 text-neon-blue hover:bg-neon-blue/20">→ JOIN ROOM</button></div>}
        {mode === 'create' && <div className="animate-fade-up"><label className="block font-display text-xs tracking-widest text-neon-green/70 mb-3">GAME DURATION</label><div className="flex gap-2 flex-wrap mb-2">{TIMER_OPTIONS.map(t => <button key={t} onClick={() => setGameDuration(t)} className={`flex-1 min-w-[3rem] py-2.5 rounded-lg font-display text-xs ${gameDuration === t ? 'bg-neon-green text-black font-bold' : 'border border-neon-green/30 text-neon-green/60 bg-neon-green/5'}`}>{t >= 60 ? `${t / 60}m` : `${t}s`}</button>)}</div><p className="mb-5 text-center font-mono text-xs text-neon-green/40">Selected: <span className="text-neon-green">{gameDuration} seconds</span></p><button onClick={handleCreate} className="btn-neon w-full py-4 rounded-xl text-lg bg-neon-green text-black mb-3">CREATE NEW ROOM</button><button onClick={() => setMode(null)} className="w-full py-2 text-sm text-white/40 font-mono">← BACK</button></div>}
        {mode === 'join' && <div className="animate-fade-up"><label htmlFor="snake-room" className="block font-display text-xs tracking-widest text-neon-blue/70 mb-2">ROOM CODE</label><input id="snake-room" className="input-neon w-full px-4 py-3 rounded-lg text-lg mb-4 uppercase tracking-widest" placeholder="XXXXXX" value={roomCode} maxLength={6} onChange={e => { setRoomCode(e.target.value.toUpperCase()); setError('') }} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) handleJoin() }} /><button onClick={handleJoin} className="btn-neon w-full py-4 rounded-xl text-lg border border-neon-blue bg-neon-blue text-black mb-3">JOIN ROOM</button><button onClick={() => setMode(null)} className="w-full py-2 text-sm text-white/40 font-mono">← BACK</button></div>}
      </section>
      <p className="mt-8 text-center font-mono text-xs text-white/30">USE ARROW KEYS / WASD / D-PAD TO CONTROL YOUR SNAKE</p>
    </main>
  )
}
