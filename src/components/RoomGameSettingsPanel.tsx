import { SlidersHorizontal } from 'lucide-react'
import type { GameFormat, IntentFrequency, RoomGameSettings } from '../data/types'

export const DEFAULT_ROOM_SETTINGS: RoomGameSettings = {
  draftStyle: 'ERA_SQUAD',
  intentFrequency: 'EVERY_5',
  defaultSpeed: 8,
  autoAdvance: true,
  allowSkipOwnMatch: true,
  recordsClickOnly: true,
  enforceCreditCap: true,
  followOnThreshold: 200,
  autoDeclareTest: true,
}

interface RoomGameSettingsPanelProps {
  settings: RoomGameSettings
  format: GameFormat
  disabled?: boolean
  onChange: (next: RoomGameSettings) => void
  compact?: boolean
}

export function RoomGameSettingsPanel({
  settings,
  format,
  disabled = false,
  onChange,
  compact = false,
}: RoomGameSettingsPanelProps) {
  const upd = <K extends keyof RoomGameSettings>(key: K, val: RoomGameSettings[K]) => {
    if (disabled) return
    onChange({ ...settings, [key]: val })
  }

  return (
    <div className={`war-panel chamfer-sm ${compact ? 'p-4 space-y-3.5' : 'p-5 space-y-4'}`}>
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-war-border/70">
        <h3 className="font-display text-xs sm:text-sm font-extrabold uppercase tracking-wider text-text-primary flex items-center gap-1.5">
          <SlidersHorizontal className="h-4 w-4 text-gold" /> Game Settings
        </h3>
        <span className="text-[10px] font-display uppercase tracking-widest text-gold">
          {disabled ? 'Locked by Host' : 'Customizable'}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        {/* Draft Style */}
        <div className="space-y-1.5">
          <p className="font-display text-[11px] font-bold uppercase text-text-muted">Squad Selection Mode</p>
          <div className="grid grid-cols-2 gap-1.5">
            {([
              { id: 'ERA_SQUAD', label: 'Era Squads' },
              { id: 'COUNTRY_POOL', label: 'Country Scroll' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => upd('draftStyle', opt.id)}
                className={`py-2 px-2 font-display text-[11px] font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                  settings.draftStyle === opt.id ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Batting Intent & Bowling Plan Frequency */}
        <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
          <p className="font-display text-[11px] font-bold uppercase text-text-muted">
            Batting Intent &amp; Bowling Plan Checkpoints
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {([
              { id: 'ONCE', label: 'One Time' },
              { id: 'EVERY_5', label: 'Every 5 Overs' },
              { id: 'EVERY_10', label: 'Every 10 Overs' },
            ] as Array<{ id: IntentFrequency; label: string }>).map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => upd('intentFrequency', opt.id)}
                className={`py-2 px-2 font-display text-[11px] font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                  settings.intentFrequency === opt.id ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border hover:border-gold'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Default Playback Speed */}
        <div className="space-y-1.5">
          <p className="font-display text-[11px] font-bold uppercase text-text-muted">Default Live Speed</p>
          <div className="grid grid-cols-3 gap-1.5">
            {([4, 8, 16] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                disabled={disabled}
                onClick={() => upd('defaultSpeed', sp)}
                className={`py-2 font-display text-[11px] font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                  settings.defaultSpeed === sp ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                }`}
              >
                {sp}X
              </button>
            ))}
          </div>
        </div>

        {/* Toggles */}
        <div className="space-y-2 md:col-span-1 lg:col-span-2">
          <p className="font-display text-[11px] font-bold uppercase text-text-muted">Match Rules</p>
          <div className="flex flex-wrap gap-2">
            {([
              { key: 'enforceCreditCap', label: 'Credit Cap' },
              { key: 'recordsClickOnly', label: 'Click-Only Records' },
              { key: 'allowSkipOwnMatch', label: 'Allow Skip Match' },
              { key: 'autoAdvance', label: 'Auto-Next Match' },
            ] as const).map((tg) => (
              <button
                key={tg.key}
                type="button"
                disabled={disabled}
                onClick={() => upd(tg.key, !settings[tg.key])}
                className={`px-3 py-1.5 font-display text-[10px] font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                  settings[tg.key] ? 'bg-turf-soft border-gold text-gold' : 'bg-war border-war-border text-text-muted'
                }`}
              >
                {tg.label}: {settings[tg.key] ? 'ON' : 'OFF'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Test-specific rules */}
      {format === 'TEST' && (
        <div className="pt-3 border-t border-war-border/70 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1.5">
            <p className="font-display text-[11px] font-bold uppercase text-gold">Test Follow-On (f/o) Lead</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { v: 200, label: '200 (Std)' },
                { v: 150, label: '150' },
                { v: null, label: 'Off' },
              ] as const).map((opt) => (
                <button
                  key={String(opt.v)}
                  type="button"
                  disabled={disabled}
                  onClick={() => upd('followOnThreshold', opt.v)}
                  className={`py-1.5 font-display text-[11px] font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                    settings.followOnThreshold === opt.v ? 'bg-gold text-white border-gold' : 'bg-war text-text-primary border-war-border'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="font-display text-[11px] font-bold uppercase text-gold">Test Captain Declarations</p>
            <div className="grid grid-cols-2 gap-1.5">
              {([true, false] as const).map((val) => (
                <button
                  key={String(val)}
                  type="button"
                  disabled={disabled}
                  onClick={() => upd('autoDeclareTest', val)}
                  className={`py-1.5 font-display text-[11px] font-bold uppercase chamfer-sm border disabled:opacity-50 ${
                    settings.autoDeclareTest === val ? 'bg-text-primary text-war border-text-primary' : 'bg-war text-text-primary border-war-border'
                  }`}
                >
                  {val ? 'Auto-Declare ON' : 'Play All Out'}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
