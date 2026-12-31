import { Code2, Trophy, Users, Globe, Activity, Cpu, MapPin, ShieldCheck } from 'lucide-react'
import { ALL_IPL_TEAMS, CLASSIC_IPL_TEAMS, INDIA_STADIUMS, ROOM_TEAMS } from '../data/indiaConditions'
import { CricketLogo } from '../components/CricketLogo'

export function AboutPage() {
  return (
    <main id="main" className="min-h-dvh bg-transparent py-4 sm:py-10 px-3 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-6">
        <div className="war-panel chamfer p-4 sm:p-8 text-center space-y-2.5 sm:space-y-3">
          <div className="flex justify-center">
            <CricketLogo size={52} className="drop-shadow-lg" />
          </div>
          <span className="inline-flex items-center gap-2 px-3 py-1 bg-war-elevated border border-gold/50 text-gold font-display text-[11px] sm:text-xs font-bold uppercase tracking-widest chamfer-sm">
            <Code2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> About Chase It
          </span>
          <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase text-text-primary">
            CHASE <span className="text-gold">IT</span>
          </h1>
          <div className="inline-block bg-war border border-gold/50 px-5 py-2.5 chamfer-sm mt-2">
            <p className="font-mono text-base sm:text-lg font-bold text-gold">
              build by "vihS"[::-1]
            </p>
          </div>
          <p className="text-sm text-text-muted max-w-2xl mx-auto pt-2 leading-relaxed">
            A light, daylight tactical cricket draft, lineup strategy, and live scoreboard simulator. Build balanced squads across <strong>T20, ODI, 5-Day Test & IPL</strong>, battle in authentic Indian stadiums, run 10-team <strong>70-match Round-Robin</strong> tournaments, and optimize every slot inside the <strong>Analyst Lab</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Globe className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">138 Players · Top + Random Draft</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Every country scroll pins the nation’s top stars up top and fills the rest randomly (10–15 players per spin) with instant 4-format records popups, uncapped talent, and a <strong>120 Cr</strong> credits budget with remove & refund.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Users className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">Free-Pick 10-Team Room</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Pick or switch any unclaimed team freely (no FIFO), let the host kick seats back to <strong>AI</strong>, lock teams via <strong>Confirm Teams</strong>, and play a full <strong>14 matches per team (70 league matches)</strong> Round-Robin crowned with the Final Trophy.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Activity className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">Live Broadcast & Team Top 10</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Drag and drop your batting order (12-man <strong>IMP</strong> squad in IPL, 15-man <strong>SUB</strong> squad in T20/ODI/Test), simulate at <strong>4X / 8X / 16X / Skip</strong>, and inspect both <strong>Whole Tournament Top 10</strong> and <strong>Team Top 10</strong> stats with your team highlighted.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Trophy className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">3D Cartoon Cricket Mascots</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Interactive helmeted cartoon cricketers wearing each franchise’s team colors, batting pads, gloves, red match ball, and willow bat — performing victory dances on wins and heartbreak emotes on losses.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <Cpu className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">Analyst Lab & What-If</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              Open the <strong>Analyst Lab</strong> after any match to see your grade, exactly where every player should bat, their true role, recommended swaps, and 140-run counterfactual What-If simulations.
            </p>
          </div>
          <div className="war-panel chamfer-sm p-5 space-y-2">
            <ShieldCheck className="h-5 w-5 text-gold" />
            <h2 className="font-display text-sm font-bold uppercase">Strict Mode Rules</h2>
            <p className="text-xs text-text-muted leading-relaxed">
              IPL enforces max <strong>4 overseas</strong> players (after 4/4, the scrolling reel lands on India). <strong>Test matches</strong> play <strong>5 full days, 4 innings</strong> with declarations (<code>d</code>), pitch wear, and MCC Law 14 <strong>Follow-On (f/o)</strong>. T20/ODI/Test use custom team names.
            </p>
          </div>
        </div>

        <div className="war-panel chamfer p-6 space-y-3">
          <h2 className="font-display text-lg font-bold uppercase text-text-primary flex items-center gap-2">
            <MapPin className="h-5 w-5 text-gold" />
            {INDIA_STADIUMS.length} Authentic Indian Cricket Stadiums
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {INDIA_STADIUMS.map((s) => (
              <div key={s.id} className="bg-war border border-war-border p-2.5 chamfer-sm">
                <p className="font-display text-xs font-bold text-text-primary truncate">{s.name}</p>
                <p className="text-[10px] text-gold">{s.city}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="war-panel chamfer p-6 space-y-4">
          <h2 className="font-display text-lg font-bold uppercase text-text-primary">
            All {ALL_IPL_TEAMS.length} IPL Franchises (IPL Mode Only)
          </h2>
          <div>
            <p className="text-[11px] font-display uppercase tracking-widest text-gold mb-2">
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
            <p className="text-[11px] font-display uppercase tracking-widest text-text-muted mb-2">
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
