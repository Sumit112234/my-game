'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { ArrowLeft, Check, Copy, Loader2, RefreshCw, TriangleAlert, Volume2, VolumeX } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { loadIdentity, parchiRequest, readRoomState, savePlayerName, writeRoomState } from '@/lib/parchi/client'
import { isParchiSoundOn, playParchiSound, setParchiSoundOn, unlockParchiAudio } from '@/lib/parchi/sound'
import WaitingRoom from './waiting-room'
import TableView from './table-view'
import JoinPanel from './join-panel'
import WinnerOverlay from './winner-overlay'
import ThemeToggle from './theme-toggle'

export default function ParchiRoom({ roomId }) {
  const [identity, setIdentity] = useState(null)
  const [pending, setPending] = useState(null)
  const [notice, setNotice] = useState(null)
  const [copied, setCopied] = useState(null)
  const [dismissedRound, setDismissedRound] = useState(null)
  const [onlineIds, setOnlineIds] = useState(null)
  const [soundOn, setSoundOn] = useState(true)
  const noticeTimer = useRef(null)
  const copyTimer = useRef(null)
  const channelRef = useRef(null)
  const subscribedRef = useRef(false)
  const stateWaitersRef = useRef([])
  const lastBroadcastRef = useRef(0)
  const lastRecoveryRef = useRef(0)

  useEffect(() => {
    setIdentity(loadIdentity())
    setSoundOn(isParchiSoundOn())
  }, [])

  // Browsers only allow audio after a gesture, so the first tap or key press unlocks it.
  useEffect(() => {
    const unlock = () => unlockParchiAudio()
    window.addEventListener('pointerdown', unlock, { passive: true })
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  const resolveStateWaiters = useCallback(() => {
    const waiters = stateWaitersRef.current
    stateWaitersRef.current = []
    for (const waiter of waiters) {
      clearTimeout(waiter.timer)
      waiter.resolve(true)
    }
  }, [])

  const waitForPeerState = useCallback(
    (timeout = 1600) =>
      new Promise((resolve) => {
        const waiter = { resolve, timer: null }
        waiter.timer = setTimeout(() => {
          stateWaitersRef.current = stateWaitersRef.current.filter((entry) => entry !== waiter)
          resolve(false)
        }, timeout)
        stateWaitersRef.current.push(waiter)
      }),
    [],
  )

  const key = identity
    ? `/api/parchi/rooms/${roomId}?playerId=${encodeURIComponent(identity.playerId)}&token=${encodeURIComponent(identity.token)}`
    : null

  // A request that lands on a server instance which has never seen this room comes back empty.
  // The state snapshot lives with the browsers, so ask the other seats for it and retry once.
  const fetchViewer = useCallback(
    async (url) => {
      let result = await parchiRequest(url, { roomId })
      if (!result.ok && result.data?.code === 'ROOM_NOT_FOUND' && Date.now() - lastRecoveryRef.current > 2500) {
        lastRecoveryRef.current = Date.now()
        if (subscribedRef.current) {
          try {
            channelRef.current?.send({ type: 'broadcast', event: 'parchi_need_state', payload: {} })
          } catch {}
        }
        const answered = await waitForPeerState()
        if (answered || readRoomState(roomId)?.s) result = await parchiRequest(url, { roomId })
      }
      return result.data
    },
    [roomId, waitForPeerState],
  )

  const { data, mutate } = useSWR(key, fetchViewer, {
    refreshInterval: 3000,
    dedupingInterval: 800,
    revalidateOnFocus: true,
    shouldRetryOnError: false,
    refreshWhenOffline: false,
  })

  const showNotice = useCallback((tone, message) => {
    setNotice({ tone, message })
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), 5200)
  }, [])

  useEffect(
    () => () => {
      clearTimeout(noticeTimer.current)
      clearTimeout(copyTimer.current)
      for (const waiter of stateWaitersRef.current) clearTimeout(waiter.timer)
      stateWaitersRef.current = []
    },
    [],
  )

  // Supabase Realtime carries the "table changed" ping and the sealed room snapshot between
  // browsers. Every rule check and every read still happens on the server.
  useEffect(() => {
    if (!identity) return undefined
    let channel = null
    try {
      channel = supabase.channel(`parchi-room-${roomId}`, {
        config: { broadcast: { self: false }, presence: { key: identity.playerId } },
      })
      channel.on('presence', { event: 'sync' }, () => {
        try {
          setOnlineIds(new Set(Object.keys(channel.presenceState() || {})))
        } catch {}
      })
      channel.on('broadcast', { event: 'parchi_changed' }, () => {
        mutate()
      })
      channel.on('broadcast', { event: 'parchi_state' }, (message) => {
        const payload = message?.payload
        if (!payload?.state) return
        const version = Number(payload.version) || 0
        writeRoomState(roomId, version, payload.state)
        if (version > lastBroadcastRef.current) lastBroadcastRef.current = version
        resolveStateWaiters()
        mutate()
      })
      channel.on('broadcast', { event: 'parchi_need_state' }, () => {
        const stored = readRoomState(roomId)
        if (!stored?.s) return
        try {
          channel.send({ type: 'broadcast', event: 'parchi_state', payload: { state: stored.s, version: stored.v } })
        } catch {}
      })
      channel.subscribe((status) => {
        subscribedRef.current = status === 'SUBSCRIBED'
        if (status !== 'SUBSCRIBED') return
        try {
          channel.track({ onlineAt: Date.now() })
        } catch {}
        if (!readRoomState(roomId)?.s) {
          try {
            channel.send({ type: 'broadcast', event: 'parchi_need_state', payload: {} })
          } catch {}
        }
      })
      channelRef.current = channel
    } catch {
      channelRef.current = null
    }
    return () => {
      channelRef.current = null
      subscribedRef.current = false
      setOnlineIds(null)
      if (channel) {
        try {
          supabase.removeChannel(channel)
        } catch {}
      }
    }
  }, [identity, roomId, mutate, resolveStateWaiters])

  // Share each freshly sealed snapshot with the other seats so their requests can rebuild the room.
  useEffect(() => {
    const blob = data?.state
    const version = data?.viewer?.version
    if (!blob || typeof version !== 'number') return
    if (version <= lastBroadcastRef.current) return
    if (readRoomState(roomId)?.s !== blob) return
    lastBroadcastRef.current = version
    try {
      channelRef.current?.send({ type: 'broadcast', event: 'parchi_state', payload: { state: blob, version } })
    } catch {}
  }, [data, roomId])

  const act = useCallback(
    async (action, payload = {}) => {
      if (!identity) return { ok: false, data: { ok: false, message: 'Your session is still loading. Try again.' } }
      unlockParchiAudio()
      setPending(action)
      const result = await parchiRequest(`/api/parchi/rooms/${roomId}/${action}`, {
        method: 'POST',
        body: { ...payload, playerId: identity.playerId, token: identity.token },
        roomId,
      })
      setPending(null)
      if (result.data?.viewer) {
        await mutate({ ok: true, viewer: result.data.viewer, state: result.data.state }, { revalidate: false })
      }
      return result
    },
    [identity, roomId, mutate],
  )

  // Realtime presence is shared by every connected seat, so it stays accurate even when
  // players are served by different server instances.
  const viewer = useMemo(() => {
    const raw = data?.viewer || null
    if (!raw || !onlineIds || onlineIds.size === 0) return raw
    return { ...raw, players: raw.players.map((player) => ({ ...player, online: onlineIds.has(player.id) })) }
  }, [data, onlineIds])
  const fatal = data && !data.viewer && data.ok === false ? data : null

  const handleCopy = useCallback(
    async (kind) => {
      const value = kind === 'code' ? roomId : `${window.location.origin}/parchi/${roomId}`
      try {
        await navigator.clipboard.writeText(value)
        setCopied(kind)
        clearTimeout(copyTimer.current)
        copyTimer.current = setTimeout(() => setCopied(null), 1900)
      } catch {
        showNotice('error', 'Clipboard is blocked in this browser — copy the room code by hand.')
      }
    },
    [roomId, showNotice],
  )

  async function handleJoin(name) {
    const result = await act('join', { name })
    if (result.ok) {
      savePlayerName(name)
      showNotice('success', `Welcome to the table, ${name.trim()}.`)
    } else {
      showNotice('error', result.data?.message || 'Could not take that seat. Try again.')
    }
  }

  async function handleStart() {
    const result = await act('start')
    if (!result.ok) showNotice('error', result.data?.message || 'The round could not start yet.')
  }

  async function handleThemeSelect(payload) {
    const result = await act('theme', payload)
    if (!result.ok) showNotice('error', result.data?.message || 'That theme could not be saved.')
  }

  async function handleKick(player) {
    const result = await act('kick', { targetId: player.id })
    if (result.ok) showNotice('info', `${player.name} was removed from the waiting room.`)
    else showNotice('error', result.data?.message || 'That player could not be removed.')
  }

  async function handlePass(chitId) {
    if (!viewer) return
    const chit = viewer.you?.hand.find((entry) => entry.id === chitId)
    const result = await act('pass', { chitId, version: viewer.version })
    if (!result.ok) {
      const soft = result.data?.code === 'STALE_STATE' || result.data?.code === 'NOT_YOUR_TURN'
      showNotice(soft ? 'info' : 'error', result.data?.message || 'That pass could not be made.')
    } else if (chit) {
      const right = viewer.players.find((player) => player.seat === (viewer.you.seat + 1) % 4)
      showNotice('success', `${chit.label} sent to ${right?.name || 'the next player'}.`)
    }
  }

  async function handleWin() {
    const result = await act('win')
    if (result.ok) {
      showNotice('success', 'Valid claim — you take the round!')
      setDismissedRound(null)
    } else {
      showNotice(result.data?.code === 'GAME_FINISHED' ? 'info' : 'error', result.data?.message || 'Not a winning hand yet.')
    }
  }

  async function handleRematch() {
    const result = await act('rematch')
    if (!result.ok) showNotice('error', result.data?.message || 'A new round could not be dealt yet.')
    else setDismissedRound(null)
  }

  function handleToggleSound() {
    const next = setParchiSoundOn(!soundOn)
    setSoundOn(next)
    if (next) playParchiSound('turn')
  }

  const header = (
    <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <Link href="/parchi" className="inline-flex items-center gap-2 font-mono text-xs tracking-widest text-ink/45 transition-colors hover:text-accent">
        <ArrowLeft className="size-4" aria-hidden="true" /> PARCHI LOBBY
      </Link>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[10px] tracking-[0.2em] text-ink/40">ROOM</span>
        <span className="font-display text-lg font-black tracking-[0.2em] text-accent">{roomId}</span>
        <button
          type="button"
          onClick={() => handleCopy('code')}
          className="parchi-icon-btn"
          aria-label={copied === 'code' ? 'Room code copied' : 'Copy room code'}
        >
          {copied === 'code' ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
        </button>
      </div>
      <div className="flex items-center gap-2">
        {viewer?.theme && <span className="parchi-chip">{viewer.theme.name}</span>}
        {viewer && viewer.status !== 'waiting' && (
          <span className="parchi-chip parchi-chip-muted">
            ROUND {viewer.round} · {viewer.status === 'finished' ? 'FINISHED' : 'LIVE'}
          </span>
        )}
        <ThemeToggle />
        <button
          type="button"
          onClick={handleToggleSound}
          className="parchi-icon-btn"
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Turn game sounds off' : 'Turn game sounds on'}
          title={soundOn ? 'Sounds on' : 'Sounds off'}
        >
          {soundOn ? <Volume2 className="size-4" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
        </button>
      </div>
    </header>
  )

  let body
  if (!identity || (!data && !fatal)) {
    body = (
      <div className="glass mx-auto mt-16 flex max-w-md flex-col items-center gap-4 rounded-2xl border border-ink/10 px-6 py-12 text-center" role="status" aria-live="polite">
        <Loader2 className="size-7 animate-spin text-accent" aria-hidden="true" />
        <p className="font-display text-lg font-bold">Setting the table…</p>
        <p className="font-mono text-[10px] tracking-[0.18em] text-ink/40">ROOM {roomId}</p>
      </div>
    )
  } else if (fatal) {
    body = (
      <div className="lobby-panel mx-auto mt-12 max-w-md rounded-2xl border p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-danger/35 bg-danger/10 text-danger">
          <TriangleAlert className="size-7" aria-hidden="true" />
        </span>
        <h1 className="mt-5 font-display text-2xl font-black">Table not found</h1>
        <p className="mt-2 text-sm leading-relaxed text-ink/55" role="alert">
          {fatal.message || 'That room is unavailable right now.'}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button type="button" onClick={() => mutate()} className="parchi-btn-ghost justify-center px-5 py-3">
            <RefreshCw className="size-4" aria-hidden="true" /> TRY AGAIN
          </button>
          <Link href="/parchi" className="parchi-btn-pass justify-center px-5 py-3">
            BACK TO PARCHI LOBBY
          </Link>
        </div>
      </div>
    )
  } else if (viewer) {
    const you = viewer.you
    const isHost = Boolean(you?.isHost)
    const hostName = viewer.players.find((player) => player.isHost)?.name
    const canJoin = !you && viewer.status === 'waiting' && viewer.players.length < viewer.maxPlayers
    const showWinnerOverlay = viewer.status === 'finished' && viewer.winner && dismissedRound !== viewer.round

    body = (
      <>
        {viewer.status === 'waiting' && canJoin && (
          <JoinPanel viewer={viewer} defaultName={identity.name} pending={pending} onJoin={handleJoin} />
        )}
        {viewer.status === 'waiting' && !canJoin && (
          <WaitingRoom
            viewer={viewer}
            you={you}
            isHost={isHost}
            pending={pending}
            copied={copied}
            onCopy={handleCopy}
            onStart={handleStart}
            onThemeSelect={handleThemeSelect}
            onKick={handleKick}
          />
        )}
        {viewer.status !== 'waiting' && (
          <TableView
            viewer={viewer}
            you={you}
            isHost={isHost}
            pending={pending}
            onPass={handlePass}
            onWin={handleWin}
            onRematch={handleRematch}
            onShowResult={() => setDismissedRound(null)}
            onNotice={showNotice}
          />
        )}
        {showWinnerOverlay && (
          <WinnerOverlay
            winner={viewer.winner}
            you={you}
            theme={viewer.theme}
            round={viewer.round}
            hostName={hostName}
            isHost={isHost}
            pending={pending}
            onRematch={isHost ? handleRematch : undefined}
            onDismiss={() => setDismissedRound(viewer.round)}
          />
        )}
      </>
    )
  } else {
    body = null
  }

  return (
    <main className="parchi-room min-h-dvh px-4 py-5 text-ink sm:px-8 sm:py-8">
      <div className="hub-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="relative mx-auto max-w-6xl">
        {header}
        {notice && (
          <div className={`parchi-notice parchi-notice-${notice.tone}`} role="status" aria-live="polite">
            {notice.message}
          </div>
        )}
        {body}
      </div>
    </main>
  )
}
