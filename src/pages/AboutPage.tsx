import { Code2, Trophy, Users, Globe, Activity, Cpu, MapPin, ShieldCheck } from 'lucide-react'
import { ALL_IPL_TEAMS, CLASSIC_IPL_TEAMS, INDIA_STADIUMS, ROOM_TEAMS } from '../data/indiaConditions'
import { CricketLogo } from '../components/CricketLogo'

export function AboutPage() {
  return (
    <main id="main" className="min-h-screen bg-transparent py-10 px-4 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Hero Header */}
        <div className="war-panel chamfer p-6 sm:p-8 text-center space-y-3">
          <div className="flex justify-center">
            <CricketLogo size={64} className="drop-shadow-lg" />
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-turf-soft border border-turf/40 text-turf-bright font-display text-xs font-bold uppercase tracking-widest chamfer-sm">
            <Code2 className="h-4 w-4" /> About Chase It
          </span>
          <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase text-text-primary">
            CHASE <span className="text-turf">IT</span>
          </h1>
          <div className="inline-block bg-war border border-gold/50 px-5 py-2.5 chamfer-sm mt-2">
            <p className="font-mono text-base sm:text-lg font-bold text-gold">
              build by "vihS"[::-1]
            </p>
          </div>
          <p className="text-sm text-text-muted max-w-2xl mx-auto pt-2 leading-relaxed">
            A tactical cricket draft, lineup strategy, and live scoreboard simulation game spanning <strong>2006–present</strong>. Build balanced squads across <strong>T20, ODI, Test & IPL</strong>, play in iconic Indian stadiums, compete in 10-team <strong>70-match Round-Robin</strong> tournaments, and dissect every decision with an AI Analyst & Monte Carlo What-If Lab.
          </p>
        </div>

        {/* Core Pillars */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Globe className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">138 Players · 10+ Per Country</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Every country spin scrolls automatically and reveals 10–15 players from that nation (9 countries including India, Australia, England, South Africa, West Indies, Sri Lanka, New Zealand, Afghanistan & Pakistan) with instant 4-format records popups, uncapped stars, and a <strong>120 Cr</strong> credits budget with remove & refund.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Users className="h-5 w-5 text-cyan" />
            <h2 className="font-display text-sm font-bold uppercase">Free-Pick 10-Team Room</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Pick or switch any unclaimed team freely (no FIFO), let the host kick seats back to <strong>AI</strong>, lock teams via <strong>Confirm Teams</strong> before drafting, and simulate a full <strong>14 matches per team (70 league matches)</strong> Round-Robin crowned with the Final Trophy.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Activity className="h-5 w-5 text-turf-bright" />
            <h2 className="font-display text-sm font-bold uppercase">Live Broadcast & Drag-Drop</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Drag and drop your batting order (12-man <strong>IMP</strong> squad in IPL, 15-man <strong>SUB</strong> squad in T20/ODI/Test), run <strong>Full Match</strong> or <strong>Batting Only</strong> at <strong>4X / 8X / 16X / Skip</strong>, and watch live batting/bowling cards plus Top 10 <strong>Stats Corner</strong> update from Match #1.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Trophy className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">3D Human Jersey Mascots</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Interactive Three.js human cricketers wearing each franchise's jersey, cricket cap, pads, gloves, and willow bat — performing unique victory celebrations on wins and dramatic heartbreak emotes on losses.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Cpu className="h-5 w-5 text-cyan" />
            <h2 className="font-display text-sm font-bold uppercase">Gemini AI & What-If Lab</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Every match ends with 140-run Monte Carlo counterfactual simulations testing batting order, intent, bowling plan, and <strong>Current Form vs. All-Time</strong> shifts — paired with an optional Gemini API grader stored only in your browser.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <ShieldCheck className="h-5 w-5 text-turf-bright" />
            <h2 className="font-display text-sm font-bold uppercase">Strict Mode Rules</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              IPL enforces max <strong>4 overseas</strong> players (after 4/4, the scrolling reel always lands on India). T20, ODI & Test have no overseas cap and use custom team names. Your drafted players never appear on AI teams.
            </p>
          </div>
        </div>

        {/* 10 Indian Stadiums */}
        <div className="war-panel chamfer p-6 space-y-3">
          <h2 className="font-display text-lg font-bold uppercase text-text-primary flex items-center gap-2">
            <MapPin className="h-5 w-5 text-gold" />
            {INDIA_STADIUMS.length} Authentic Indian Cricket Stadiums
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {INDIA_STADIUMS.map((s) => (
              <div key={s.id} className="bg-war border border-war-border p-2.5 chamfer-sm">
                <p className="font-display text-xs font-bold text-text-primary truncate">{s.name}</p>
                <p className="text-[10px] text-turf-bright">{s.city}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 15 IPL Franchises */}
        <div className="war-panel chamfer p-6 space-y-4">
          <h2 className="font-display text-lg font-bold uppercase text-text-primary">
            All {ALL_IPL_TEAMS.length} IPL Franchises (IPL Mode Only)
          </h2>
          <div>
            <p className="text-[11px] font-display uppercase tracking-widest text-turf-bright mb-2">
              Current 10 Teams
            </p>
            <div className="flex flex-wrap gap-2">
              {ROOM_TEAMS.map((t) => (
                <span
                  key={t.id}
                  className="px-2.5 py-1 text-xs font-display font-bold text-war chamfer-sm"
                  style={{ backgroundColor: t.primaryColor }}
                >
                  {t.shortCode} · {t.name}
                </span>
              ))}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-display uppercase tracking-widest text-gold mb-2">
              Classic & Removed Teams ({CLASSIC_IPL_TEAMS.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {CLASSIC_IPL_TEAMS.map((t) => (
                <span
                  key={t.id}
                  className="px-2.5 py-1 text-xs font-display font-bold text-white border border-war-border chamfer-sm"
                  style={{ backgroundColor: t.primaryColor }}
                >
                  {t.shortCode} · {t.name}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
