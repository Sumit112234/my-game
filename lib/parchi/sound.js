// Small Web Audio synth for the 16 Parchi table: nothing to download and nothing plays
// until a tap or key press unlocks the AudioContext.
const STORAGE_KEY = 'parchiSoundOn'

let context = null
let noiseBuffer = null
let enabled = true
let preferenceLoaded = false

function loadPreference() {
  if (preferenceLoaded || typeof window === 'undefined') return
  preferenceLoaded = true
  try {
    enabled = window.localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {}
}

function getContext() {
  if (typeof window === 'undefined') return null
  if (!context) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext
    if (!AudioCtor) return null
    try {
      context = new AudioCtor()
    } catch {
      return null
    }
  }
  if (context.state === 'suspended') context.resume().catch(() => {})
  return context
}

export function isParchiSoundOn() {
  loadPreference()
  return enabled
}

export function setParchiSoundOn(next) {
  loadPreference()
  enabled = Boolean(next)
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {}
  if (enabled) getContext()
  return enabled
}

export function unlockParchiAudio() {
  loadPreference()
  if (enabled) getContext()
}

function getNoise(ctx) {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.8), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1
  noiseBuffer = buffer
  return buffer
}

function playTone(ctx, { freq, to, type = 'sine', at = 0, length = 0.14, volume = 0.15, attack = 0.008 }) {
  const start = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, start)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, start + length)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(volume, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(start)
  osc.stop(start + length + 0.04)
}

function playWhoosh(ctx, { at = 0, length = 0.22, volume = 0.12, from = 2400, to = 520, q = 1.1 }) {
  const start = ctx.currentTime + at
  const source = ctx.createBufferSource()
  source.buffer = getNoise(ctx)
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = q
  filter.frequency.setValueAtTime(from, start)
  filter.frequency.exponentialRampToValueAtTime(to, start + length)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(volume, start + length * 0.25)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length)
  source.connect(filter).connect(gain).connect(ctx.destination)
  source.start(start)
  source.stop(start + length + 0.04)
}

function play(key) {
  const ctx = getContext()
  if (!ctx) return
  switch (key) {
    case 'shuffle': {
      for (let i = 0; i < 6; i += 1) {
        playWhoosh(ctx, { at: i * 0.075, length: 0.09, volume: 0.09, from: 1900 + (i % 3) * 650, to: 620, q: 0.85 })
      }
      playTone(ctx, { freq: 180, to: 138, type: 'triangle', at: 0.02, length: 0.09, volume: 0.08 })
      break
    }
    case 'deal':
      playTone(ctx, { freq: 640, to: 390, type: 'triangle', length: 0.06, volume: 0.085, attack: 0.004 })
      break
    case 'pass':
      playWhoosh(ctx, { length: 0.24, volume: 0.14, from: 2700, to: 520 })
      playTone(ctx, { freq: 720, to: 430, type: 'sine', length: 0.16, volume: 0.055 })
      break
    case 'receive':
      playWhoosh(ctx, { length: 0.2, volume: 0.1, from: 2200, to: 720 })
      playTone(ctx, { freq: 783.99, type: 'triangle', at: 0.15, length: 0.16, volume: 0.14 })
      playTone(ctx, { freq: 1174.66, type: 'sine', at: 0.25, length: 0.22, volume: 0.12 })
      break
    case 'turn':
      playTone(ctx, { freq: 587.33, type: 'triangle', length: 0.14, volume: 0.09 })
      playTone(ctx, { freq: 880, type: 'sine', at: 0.11, length: 0.18, volume: 0.09 })
      break
    case 'select':
      playTone(ctx, { freq: 960, type: 'sine', length: 0.05, volume: 0.06, attack: 0.003 })
      break
    case 'reject':
      playTone(ctx, { freq: 233, to: 174, type: 'sawtooth', length: 0.16, volume: 0.11 })
      playTone(ctx, { freq: 233, to: 174, type: 'sawtooth', at: 0.18, length: 0.16, volume: 0.11 })
      break
    case 'win': {
      const fanfare = [523.25, 659.25, 783.99, 1046.5]
      fanfare.forEach((freq, index) => {
        playTone(ctx, { freq, type: 'triangle', at: index * 0.13, length: 0.22, volume: 0.16 })
        playTone(ctx, { freq: freq / 2, type: 'sine', at: index * 0.13, length: 0.24, volume: 0.07 })
      })
      fanfare.concat(1318.51).forEach((freq, index) => {
        playTone(ctx, { freq, type: 'sine', at: 0.56 + index * 0.035, length: 0.9, volume: 0.085, attack: 0.03 })
      })
      ;[1567.98, 1975.53, 2349.32].forEach((freq, index) => {
        playTone(ctx, { freq, type: 'sine', at: 0.88 + index * 0.11, length: 0.3, volume: 0.055 })
      })
      break
    }
    default:
      break
  }
}

export function playParchiSound(key) {
  loadPreference()
  if (!enabled) return
  try {
    play(key)
  } catch {}
}
