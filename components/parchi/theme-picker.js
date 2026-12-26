'use client'

import { useEffect, useState } from 'react'
import { Check, Palette } from 'lucide-react'
import { PRESET_THEMES } from '@/lib/parchi/themes'
import { CATEGORY_COLORS } from '@/lib/parchi/client'

const EMPTY_CUSTOM = ['', '', '', '']

export default function ThemePicker({ theme, isHost, status, pending, onSelect }) {
  const [customOpen, setCustomOpen] = useState(theme?.key === 'custom')
  const [custom, setCustom] = useState(EMPTY_CUSTOM)
  const appliedCustom = theme?.isCustom && Array.isArray(theme.categories) ? theme.categories.join('|') : ''

  useEffect(() => {
    if (!appliedCustom) return
    setCustomOpen(true)
    setCustom(appliedCustom.split('|'))
  }, [appliedCustom])

  const editable = isHost && status === 'waiting'
  const busy = pending === 'theme'
  const trimmed = custom.map((value) => value.trim())
  const customValid =
    trimmed.every((value) => value.length > 0) &&
    new Set(trimmed.map((value) => value.toLowerCase())).size === 4

  function submitCustom(event) {
    event.preventDefault()
    if (!customValid || busy) return
    onSelect({ themeKey: 'custom', customCategories: trimmed })
  }

  return (
    <section className="glass rounded-2xl border border-white/10 p-5" aria-labelledby="parchi-theme-title">
      <header className="flex items-center justify-between gap-3">
        <span className="font-mono text-[10px] tracking-[0.2em] text-white/50">CHIT THEME</span>
        <Palette className="size-4 text-neon-pink" aria-hidden="true" />
      </header>

      <h2 id="parchi-theme-title" className="mt-2 font-display text-xl font-bold">
        {theme?.name || 'Food'}
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {(theme?.categories || []).map((label, index) => (
          <li
            key={`${label}-${index}`}
            className="parchi-cat-chip"
            style={{ '--chit': CATEGORY_COLORS[index], '--chit-soft': `${CATEGORY_COLORS[index]}22` }}
          >
            <span className="parchi-cat-dot" aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
      <p className="mt-3 font-mono text-[10px] tracking-[0.14em] text-white/35">4 CHITS PER CATEGORY · 16 CHITS TOTAL</p>

      {editable && (
        <div className="mt-5 border-t border-white/10 pt-4">
          <p className="mb-2 font-mono text-[10px] tracking-[0.18em] text-white/45">HOST · PICK THE THEME</p>
          <div className="flex flex-wrap gap-2">
            {PRESET_THEMES.map((preset) => {
              const active = theme?.key === preset.key
              return (
                <button
                  key={preset.key}
                  type="button"
                  aria-pressed={active}
                  disabled={busy}
                  onClick={() => {
                    setCustomOpen(false)
                    onSelect({ themeKey: preset.key })
                  }}
                  className={`parchi-theme-btn ${active ? 'parchi-theme-btn-active' : ''}`}
                >
                  {preset.name}
                  {active && <Check className="size-3" aria-hidden="true" />}
                </button>
              )
            })}
            <button
              type="button"
              aria-pressed={theme?.key === 'custom'}
              aria-expanded={customOpen}
              disabled={busy}
              onClick={() => setCustomOpen((open) => !open)}
              className={`parchi-theme-btn ${theme?.key === 'custom' ? 'parchi-theme-btn-active' : ''}`}
            >
              Custom
            </button>
          </div>

          {customOpen && (
            <form onSubmit={submitCustom} className="mt-4">
              <p className="mb-2 font-mono text-[10px] tracking-[0.16em] text-white/45">FOUR CATEGORIES FOR YOUR OWN THEME</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {custom.map((value, index) => (
                  <label key={index} className="block">
                    <span className="sr-only">{`Custom category ${index + 1}`}</span>
                    <input
                      value={value}
                      maxLength={22}
                      onChange={(event) => {
                        const next = [...custom]
                        next[index] = event.target.value
                        setCustom(next)
                      }}
                      placeholder={`Category ${index + 1}`}
                      className="chess-input w-full rounded-lg px-3 py-2 text-sm"
                      autoComplete="off"
                    />
                  </label>
                ))}
              </div>
              <button type="submit" disabled={!customValid || busy} className="parchi-btn-pass mt-3 w-full justify-center py-2.5 text-[11px]">
                {busy ? 'SAVING…' : 'APPLY CUSTOM THEME'}
              </button>
            </form>
          )}
        </div>
      )}

      {status === 'waiting' && !isHost && (
        <p className="mt-4 text-sm text-white/40">The host picks the theme before the round begins.</p>
      )}
    </section>
  )
}
