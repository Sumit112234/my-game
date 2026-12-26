'use client'

import { ScrollText } from 'lucide-react'

const RULES = [
  'On your turn, pass one chit to the next player — the seat on your right.',
  'The chit you just received is locked: you must pass a different one.',
  'Hold four chits of the same category to win — the extra chit in a five-chit hand does not break the set.',
  'Press I WON! any time you hold a matching four. A valid claim ends the round and scores +10 points.',
]

export default function RulesCard({ className = '' }) {
  return (
    <section className={`glass rounded-2xl border border-white/10 p-4 ${className}`} aria-labelledby="parchi-rules-title">
      <header className="mb-3 flex items-center gap-2">
        <ScrollText className="size-4 text-neon-pink" aria-hidden="true" />
        <h2 id="parchi-rules-title" className="font-mono text-[10px] tracking-[0.2em] text-white/50">
          HOW A ROUND WORKS
        </h2>
      </header>
      <ol className="space-y-2.5">
        {RULES.map((rule, index) => (
          <li key={rule} className="flex gap-3 text-sm leading-snug text-white/60">
            <span className="parchi-rule-index" aria-hidden="true">{index + 1}</span>
            <span>{rule}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
