'use client'
import Link from 'next/link'
import { ArrowUpRight, Crown, Gamepad2, Sparkles, Swords } from 'lucide-react'

const games = [
  { title: 'Snake.io', eyebrow: 'ARCADE / MULTIPLAYER', description: 'Outmaneuver the arena, grow your snake, and climb the leaderboard with friends.', href: '/snake', icon: 'snake', color: 'green', number: '01', action: 'ENTER ARENA' },
  { title: 'Chess Master', eyebrow: 'STRATEGY / 1V1', description: 'Challenge a friend to a real-time match. Every move matters; every match is yours to win.', href: '/chess', icon: 'chess', color: 'blue', number: '02', action: 'PLAY CHESS' },
  { title: '16 Parchi', eyebrow: 'PARTY / 4 PLAYERS', description: 'Pass a chit, keep the ones that match, and be first to hold four of a kind. A noisy little race for four friends.', href: '/parchi', icon: 'parchi', color: 'pink', number: '03', action: 'DEAL THE CHITS' },
]

function GameCard({ game }) {
  return <article className={`game-card game-card-${game.color} group relative flex min-h-[360px] flex-col overflow-hidden rounded-2xl border p-7 sm:p-9`}>
    <div className="pointer-events-none absolute -right-10 -top-12 h-56 w-56 rounded-full opacity-10 blur-3xl transition-opacity group-hover:opacity-20" />
    <div className="relative flex items-center justify-between"><span className="font-mono text-xs tracking-[0.2em] text-white/40">{game.number} / AVAILABLE</span><span className="rounded-full border border-white/10 px-3 py-1 font-mono text-[10px] tracking-[0.15em] text-white/50">LIVE</span></div>
    <div className="relative my-auto flex items-center justify-center py-8" aria-hidden="true">
      {game.icon === 'snake' ? <div className="snake-art"><span /><span /><span /><span /><span /><i /></div> : game.icon === 'chess' ? <div className="chess-art"><Crown /><span>♞</span></div> : <div className="parchi-art"><span>A</span><span>B</span><span>C</span><span>D</span></div>}
    </div>
    <div className="relative"><p className="mb-2 font-mono text-[10px] tracking-[0.2em] text-white/45">{game.eyebrow}</p><h2 className="font-display text-3xl font-black tracking-wide text-white sm:text-4xl">{game.title}</h2><p className="mt-3 max-w-sm text-base leading-relaxed text-white/55">{game.description}</p><Link href={game.href} className="game-action mt-7 flex w-full items-center justify-between rounded-xl border px-5 py-4 font-display text-xs font-bold tracking-[0.14em] transition-all group-hover:translate-y-[-1px]"><span>{game.action}</span><ArrowUpRight className="size-4" aria-hidden="true" /></Link></div>
  </article>
}

export default function Home() {
  return <main className="game-hub min-h-screen overflow-hidden px-5 py-8 text-white sm:px-8 sm:py-12">
    <div className="hub-grid pointer-events-none absolute inset-0" aria-hidden="true" />
    <div className="relative mx-auto max-w-6xl">
      <header className="mb-14 flex items-center justify-between sm:mb-20"><Link href="/" aria-label="GameHub home" className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-neon-green"><Gamepad2 className="size-5" /></span><span className="font-display text-sm font-black tracking-[0.22em]">GAME<span className="text-neon-green">HUB</span></span></Link><span className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-white/40"><span className="size-1.5 animate-pulse rounded-full bg-neon-green" /> MULTIPLAYER ONLINE</span></header>
      <section className="mb-10 max-w-3xl sm:mb-14"><p className="mb-4 flex items-center gap-2 font-mono text-xs tracking-[0.22em] text-neon-green"><Sparkles className="size-4" /> YOUR NEXT MATCH STARTS HERE</p><h1 className="font-display text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">Pick your <span className="hub-gradient">game.</span></h1><p className="mt-5 max-w-xl text-lg leading-relaxed text-white/50">Three ways to play. One place to meet your rivals.</p></section>
      <section aria-label="Available games" className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{games.map(game => <GameCard key={game.title} game={game} />)}</section>
      <footer className="mt-12 flex flex-col gap-3 border-t border-white/[0.08] pt-5 text-xs text-white/35 sm:flex-row sm:items-center sm:justify-between"><span>BUILT FOR FRIENDLY COMPETITION</span><span className="flex items-center gap-2"><Swords className="size-3.5" /> INVITE A FRIEND. MAKE A MOVE.</span></footer>
    </div>
  </main>
}
