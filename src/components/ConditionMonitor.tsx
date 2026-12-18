import { useState } from 'react'
import type { Character } from '../lib/character'
import { healOptions, monitorSize, woundModifier } from '../lib/combat'
import type { CharState } from '../lib/useCharState'

type Track = 'physical' | 'stun' | 'overflow'

function Boxes({
  count,
  filled,
  onSet,
  color,
  modifiers = true,
}: {
  count: number
  filled: number
  onSet: (n: number) => void
  color: string
  modifiers?: boolean
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {Array.from({ length: count }, (_, i) => {
        const on = i < filled
        const mod = modifiers && (i + 1) % 3 === 0 ? -((i + 1) / 3) : null
        return (
          <span key={i} className="flex items-center gap-1">
            <button
              type="button"
              title={`${i + 1} Kästchen`}
              // Klick auf das letzte gefüllte Kästchen leert es wieder
              onClick={() => onSet(filled === i + 1 ? i : i + 1)}
              className={`h-7 w-7 rounded border font-mono text-[10px] transition-colors ${
                on ? `${color} text-slate-950` : 'border-slate-600 bg-slate-950 text-slate-600 hover:border-slate-400'
              }`}
            >
              {mod ?? ''}
            </button>
            {mod !== null && i + 1 < count && <span className="w-1" />}
          </span>
        )
      })}
    </div>
  )
}

export function ConditionMonitor({ c, state, update }: { c: Character; state: CharState; update: (p: Partial<CharState>) => void }) {
  const size = monitorSize(c)
  const options = healOptions(c)
  const [optId, setOptId] = useState(options[0]?.id)
  const [hits, setHits] = useState(1)
  const [track, setTrack] = useState<'physical' | 'stun'>('stun')
  const opt = options.find((o) => o.id === optId) ?? options[0]

  const physical = Math.min(state.physical, size.physical)
  const stun = Math.min(state.stun, size.stun)
  const overflow = Math.min(state.overflow, size.overflow)
  const mod = woundModifier(physical, stun)

  const set = (t: Track, n: number) => {
    if (t === 'physical' && n < size.physical) update({ physical: n, overflow: 0 })
    else update({ [t]: n })
  }

  const status =
    overflow >= size.overflow && size.overflow > 0
      ? { text: 'Tot', cls: 'bg-red-600 text-white' }
      : overflow > 0 || physical >= size.physical
        ? { text: 'Bewusstlos & sterbend – Überzähliger Schaden läuft', cls: 'bg-red-500/20 text-red-300 border border-red-500/50' }
        : stun >= size.stun
          ? { text: 'Bewusstlos (geistiger Monitor voll)', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/50' }
          : null

  const applyHealing = () => {
    if (!opt || hits <= 0) return
    const target: 'physical' | 'stun' = opt.track === 'both' ? track : opt.track
    if (target === 'physical') {
      // Erst Überzähligen Schaden, dann körperliche Kästchen heilen
      const fromOverflow = Math.min(overflow, hits)
      update({ overflow: overflow - fromOverflow, physical: Math.max(0, physical - (hits - fromOverflow)) })
    } else {
      update({ stun: Math.max(0, stun - hits) })
    }
  }

  return (
    <section className="card no-print rounded-lg border border-slate-800 bg-slate-900/60 p-4 md:col-span-2 xl:col-span-3">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="font-mono text-xs font-semibold tracking-[0.2em] text-neon uppercase">Zustandsmonitor</h2>
        <span
          className={`rounded px-2 py-0.5 font-mono text-sm ${mod < 0 ? 'bg-accent/15 text-accent' : 'bg-slate-800 text-slate-400'}`}
          title="−1 je 3 Kästchen Schaden, auf alle Proben"
        >
          Wundmodifikator {mod === 0 ? '±0' : mod}
        </span>
        {status && <span className={`rounded px-2 py-0.5 text-sm ${status.cls}`}>{status.text}</span>}
        <button
          type="button"
          className="ml-auto rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-400 hover:border-neon hover:text-neon"
          onClick={() => update({ physical: 0, stun: 0, overflow: 0 })}
        >
          Alles heilen
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span>Körperlich <span className="font-mono text-slate-400">{physical}/{size.physical}</span></span>
            <span className="font-mono text-[10px] text-slate-500">8 + KON/2</span>
          </div>
          <Boxes count={size.physical} filled={physical} onSet={(n) => set('physical', n)} color="border-red-400 bg-red-400" />
          {(physical >= size.physical || overflow > 0) && (
            <div className="mt-2">
              <div className="mb-1 text-xs text-slate-400">
                Überzähliger Schaden <span className="font-mono">{overflow}/{size.overflow}</span>
                <span className="ml-2 font-mono text-[10px] text-slate-500">KON × 2</span>
              </div>
              <Boxes count={size.overflow} filled={overflow} onSet={(n) => set('overflow', n)} color="border-red-700 bg-red-700" modifiers={false} />
            </div>
          )}
        </div>
        <div>
          <div className="mb-1 flex justify-between text-sm">
            <span>Geistig <span className="font-mono text-slate-400">{stun}/{size.stun}</span></span>
            <span className="font-mono text-[10px] text-slate-500">8 + WIL/2</span>
          </div>
          <Boxes count={size.stun} filled={stun} onSet={(n) => set('stun', n)} color="border-amber-300 bg-amber-300" />
        </div>
      </div>

      {/* Heilung */}
      {options.length > 0 && (
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-800 pt-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">Heilung</span>
            <select className="rounded border border-slate-700 bg-slate-950 px-2 py-1" value={opt?.id} onChange={(e) => setOptId(e.target.value)}>
              {options.map((o) => (
                <option key={o.id} value={o.id}>{o.label} – Pool {o.pool}</option>
              ))}
            </select>
          </label>
          {opt?.track === 'both' && (
            <label className="flex flex-col gap-1">
              <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">Monitor</span>
              <select className="rounded border border-slate-700 bg-slate-950 px-2 py-1" value={track} onChange={(e) => setTrack(e.target.value as 'physical' | 'stun')}>
                <option value="stun">Geistig</option>
                <option value="physical">Körperlich</option>
              </select>
            </label>
          )}
          <label className="flex flex-col gap-1">
            <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">Erfolge</span>
            <input
              type="number"
              min={0}
              max={30}
              value={hits}
              onChange={(e) => setHits(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono"
            />
          </label>
          <button
            type="button"
            onClick={applyHealing}
            className="rounded border border-neon/60 bg-neon/10 px-3 py-1 text-neon hover:bg-neon/20"
          >
            Heilen
          </button>
          {opt && <p className="basis-full text-xs text-slate-400">{opt.note}. Würfeln, Erfolge eintragen, „Heilen“ klicken.</p>}
        </div>
      )}
    </section>
  )
}
