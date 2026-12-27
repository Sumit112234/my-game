'use client'

import { ScrollText } from 'lucide-react'

const RULES = [
  'Each category in the theme is worth points: 100, 200, 300 and 400.',
  'On your turn, pass one chit to the next player — the seat on your right.',
  'The chit you just received is locked: you must pass a different one.',
  'Hold all four chits of one category to win. Press I WON! to claim it — that category’s points are added to your score.',
  'The opening seat is picked at random. After a win, the winner passes the first chit again in the rematch.',
  'On a phone, just tap a chit to pass it — the pass button is not needed.',
]

export default function RulesCard({ className = '' }) {
  return (
    <section className={`glass rounded-2xl border border-ink/10 p-4 ${className}`} aria-labelledby="parchi-rules-title">
      <header className="mb-3 flex items-center gap-2">
        <ScrollText className="size-4 text-accent" aria-hidden="true" />
        <h2 id="parchi-rules-title" className="font-mono text-[10px] tracking-[0.2em] text-ink/50">
          HOW A ROUND WORKS
        </h2>
      </header>
      <ol className="space-y-2.5">
        {RULES.map((rule, index) => (
          <li key={rule} className="flex gap-3 text-sm leading-snug text-ink/60">
            <span className="parchi-rule-index" aria-hidden="true">{index + 1}</span>
            <span>{rule}</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
