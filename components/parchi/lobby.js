'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { ArrowLeft, KeyRound, Layers3, Plus, Sparkles } from 'lucide-react'
import { loadIdentity, parchiRequest, requestRoomState, savePlayerName, writeRoomState } from '@/lib/parchi/client'
import LeaderboardPanel from './leaderboard-panel'
import ThemeToggle from './theme-toggle'

export default function ParchiLobby() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [roomCode, setRoomCode] = useState('')
  const [mode, setMode] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(null)

  useEffect(() => {
    const identity = loadIdentity()
    if (identity?.name) setName(identity.name)
  }, [])

  async function createRoom() {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('Add your name before opening a table.')
      return
    }
    const identity = loadIdentity()
    setBusy('create')
    setError('')
    const result = await parchiRequest('/api/parchi/rooms', {
      method: 'POST',
      body: { name: trimmed, playerId: identity.playerId, token: identity.token },
    })
    setBusy(null)
    if (!result.ok) {
      setError(result.data?.message || 'Could not open a table. Please try again.')
      return
    }
    savePlayerName(trimmed)
    writeRoomState(result.data.roomId, result.data.viewer?.version ?? 0, result.data.state)
    router.push(`/parchi/${result.data.roomId}`)
  }

  async function joinRoom() {
    const trimmed = name.trim()
    const code = roomCode.trim().toUpperCase()
    if (!trimmed) {
      setError('Add your name before joining a table.')
      return
    }
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      setError('Enter a valid six-character room code.')
      return
    }
    const identity = loadIdentity()
    setBusy('join')
    setError('')
    // Pull the sealed room snapshot from the players already at the table before joining.
    await requestRoomState(code)
    const result = await parchiRequest(`/api/parchi/rooms/${code}/join`, {
      method: 'POST',
      body: { name: trimmed, playerId: identity.playerId, token: identity.token },
      roomId: code,
    })
    setBusy(null)
    if (!result.ok) {
      setError(result.data?.message || 'Could not join that room. Check the code and try again.')
      return
    }
    savePlayerName(trimmed)
    router.push(`/parchi/${code}`)
  }

  function handleFormKeyDown(event) {
    if (event.key !== 'Enter') return
    if (event.nativeEvent?.isComposing || event.keyCode === 229) return
    event.preventDefault()
    if (mode === 'create') createRoom()
    else joinRoom()
  }

  return (
    <main className="parchi-lobby min-h-screen px-5 py-7 text-ink sm:px-8 sm:py-10">
      <div className="hub-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-5xl">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2 font-mono text-xs tracking-widest text-ink/45 transition-colors hover:text-accent">
            <ArrowLeft className="size-4" aria-hidden="true" /> GAME HUB
          </Link>
          <ThemeToggle />
        </div>

        <header className="mb-10 mt-10 text-center sm:mb-14 sm:mt-12">
          <div className="parchi-art mx-auto mb-6" aria-hidden="true">
            <span>A</span>
            <span>B</span>
            <span>C</span>
            <span>D</span>
          </div>
          <p className="flex items-center justify-center gap-2 font-mono text-[10px] tracking-[0.26em] text-accent/80">
            <Sparkles className="size-3.5" aria-hidden="true" /> PARTY GAME / 4 PLAYERS
          </p>
          <h1 className="mt-3 font-display text-4xl font-black tracking-tight sm:text-5xl">
            16 <span className="text-accent">Parchi</span>
          </h1>
          <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-ink/50 sm:text-lg">
            Four players. Sixteen chits. Pass one, keep three, and be the first to hold four of a kind.
          </p>
        </header>

        <div className="mx-auto grid max-w-3xl gap-5 md:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setMode('create')
              setError('')
            }}
            className={`lobby-choice rounded-2xl border p-6 text-left transition-all sm:p-8 ${mode === 'create' ? 'lobby-choice-active' : ''}`}
          >
            <span className="grid size-12 place-items-center rounded-xl bg-accent/10 text-accent">
              <Plus className="size-6" aria-hidden="true" />
            </span>
            <span className="mt-7 block font-display text-xl font-bold">Open a table</span>
            <span className="mt-2 block text-sm leading-relaxed text-ink/45">
              Host a room, pick the chit theme, and invite three friends with your room code.
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join')
              setError('')
            }}
            className={`lobby-choice rounded-2xl border p-6 text-left transition-all sm:p-8 ${mode === 'join' ? 'lobby-choice-active' : ''}`}
          >
            <span className="grid size-12 place-items-center rounded-xl bg-mint/10 text-mint">
              <KeyRound className="size-6" aria-hidden="true" />
            </span>
            <span className="mt-7 block font-display text-xl font-bold">Join with a code</span>
            <span className="mt-2 block text-sm leading-relaxed text-ink/45">
              Got a six-character room code? Grab a seat at the table and start passing chits.
            </span>
          </button>
        </div>

        {mode && (
          <section className="lobby-panel mx-auto mt-5 max-w-3xl rounded-2xl border p-6 sm:p-8" aria-label={mode === 'create' ? 'Open a Parchi table' : 'Join a Parchi table'}>
            <label htmlFor="parchi-name" className="mb-2 block font-mono text-[10px] tracking-[0.18em] text-ink/55">
              YOUR PLAYER NAME
            </label>
            <input
              id="parchi-name"
              value={name}
              maxLength={20}
              onChange={(event) => {
                setName(event.target.value)
                setError('')
              }}
              onKeyDown={handleFormKeyDown}
              placeholder="e.g. ChitChampion"
              className="chess-input w-full rounded-xl px-4 py-3 text-base"
              autoComplete="nickname"
            />
            {mode === 'join' && (
              <>
                <label htmlFor="parchi-room-code" className="mb-2 mt-5 block font-mono text-[10px] tracking-[0.18em] text-ink/55">
                  ROOM CODE
                </label>
                <input
                  id="parchi-room-code"
                  value={roomCode}
                  maxLength={6}
                  onChange={(event) => {
                    setRoomCode(event.target.value.replace(/[^a-z0-9]/gi, '').toUpperCase())
                    setError('')
                  }}
                  onKeyDown={handleFormKeyDown}
                  placeholder="ABC123"
                  className="chess-input w-full rounded-xl px-4 py-3 font-mono text-lg uppercase tracking-[0.2em]"
                  autoComplete="off"
                />
              </>
            )}
            {error && (
              <p role="alert" className="mt-3 text-sm text-danger">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={mode === 'create' ? createRoom : joinRoom}
              disabled={busy !== null}
              className="parchi-btn-pass mt-6 w-full justify-center py-3.5"
            >
              {mode === 'create' ? <Plus className="size-4" aria-hidden="true" /> : <KeyRound className="size-4" aria-hidden="true" />}
              {busy === 'create' ? 'OPENING TABLE…' : busy === 'join' ? 'TAKING A SEAT…' : mode === 'create' ? 'OPEN A TABLE' : 'JOIN THE TABLE'}
            </button>
          </section>
        )}

        <div className="mx-auto mt-10 max-w-3xl">
          <LeaderboardPanel />
        </div>

        <p className="mx-auto mt-8 flex max-w-2xl items-start justify-center gap-2 text-center font-mono text-[10px] leading-relaxed text-ink/30">
          <Layers3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          Every pass and win is checked on the game server, so hands stay private and turn order stays fair. Tables sync live over Supabase Realtime.
        </p>
      </div>
    </main>
  )
}
