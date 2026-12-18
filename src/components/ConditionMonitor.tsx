import { useEffect, useRef, useState } from 'react'
import type { Character } from '../lib/character'
import { healMethods, monitorSize, woundModifier, type HealMethod, type HealTrack } from '../lib/combat'
import type { CharState } from '../lib/useCharState'

type Track = HealTrack | 'overflow'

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

const TRACK_LABEL: Record<HealTrack, string> = { stun: 'Geistig', physical: 'Körperlich' }

/** Kleines Modal: Methode wählen, Erfolge eintragen, heilen */
function HealPopover({
  methods,
  damaged,
  onHeal,
  onClose,
}: {
  methods: HealMethod[]
  damaged: Record<HealTrack, boolean>
  onHeal: (track: HealTrack, hits: number) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [methodId, setMethodId] = useState<HealMethod['id']>('natural')
  const method = methods.find((m) => m.id === methodId)!
  const preferred = method.tracks.find((t) => damaged[t]) ?? method.tracks[0]
  const [track, setTrack] = useState<HealTrack>(preferred)
  const [hits, setHits] = useState(1)
  const [rating, setRating] = useState(method.rating ?? 3)

  // Methode gewechselt: sinnvollen Monitor vorwählen
  useEffect(() => {
    setTrack(method.tracks.find((t) => damaged[t]) ?? method.tracks[0])
    if (method.rating !== undefined) setRating(method.rating)
  }, [methodId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Schließen bei Klick außerhalb oder Escape
  useEffect(() => {
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('mousedown', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  const basePool = method.pool?.[track]
  const pool =
    method.id === 'medkit' && basePool ? String(Number(basePool) + rating) : basePool

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Heilen"
      className="absolute top-9 right-0 z-20 w-[22rem] rounded-lg border border-neon/40 bg-slate-950 p-3 shadow-xl shadow-black/60"
    >
      <div className="mb-3 flex flex-wrap gap-1">
        {methods.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMethodId(m.id)}
            className={`rounded px-2 py-0.5 text-xs ${m.id === methodId ? 'bg-neon/20 text-neon' : 'text-slate-400 hover:text-slate-200'}`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {method.tracks.length > 1 && (
        <div className="mb-3 flex gap-1">
          {method.tracks.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTrack(t)}
              className={`flex-1 rounded border px-2 py-1 text-sm ${t === track ? 'border-neon text-neon' : 'border-slate-700 text-slate-400'}`}
            >
              {TRACK_LABEL[t]}
              {!damaged[t] && <span className="ml-1 text-[10px] text-slate-500">(heil)</span>}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-end gap-3">
        {pool !== undefined && (
          <div>
            <div className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">Pool</div>
            <div className="font-mono text-2xl text-neon">{pool}</div>
          </div>
        )}
        {method.id === 'medkit' && (
          <label className="flex flex-col">
            <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">MedKit-Stufe</span>
            <input
              type="number" min={1} max={6} value={rating}
              onChange={(e) => setRating(Math.min(6, Math.max(1, Number(e.target.value) || 1)))}
              className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
            />
          </label>
        )}
        <label className="flex flex-col">
          <span className="font-mono text-[10px] tracking-wider text-slate-500 uppercase">Erfolge</span>
          <input
            type="number" min={0} max={30} value={hits} autoFocus
            onChange={(e) => setHits(Math.max(0, Number(e.target.value) || 0))}
            onKeyDown={(e) => e.key === 'Enter' && onHeal(track, hits)}
            className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono"
          />
        </label>
        <button
          type="button"
          onClick={() => onHeal(track, hits)}
          className="ml-auto rounded border border-neon/60 bg-neon/10 px-3 py-1 text-neon hover:bg-neon/20"
        >
          Heilen
        </button>
      </div>
      <p className="mt-3 text-xs text-slate-400">{method.note}</p>
    </div>
  )
}

export function ConditionMonitor({ c, state, update }: { c: Character; state: CharState; update: (p: Partial<CharState>) => void }) {
  const size = monitorSize(c)
  const [open, setOpen] = useState(false)

  const physical = Math.min(state.physical, size.physical)
  const stun = Math.min(state.stun, size.stun)
  const overflow = Math.min(state.overflow, size.overflow)
  const mod = woundModifier(physical, stun)

  const set = (t: Track, n: number) => {
    if (t === 'physical' && n < size.physical) update({ physical: n, overflow: 0 })
    else update({ [t]: n })
  }

  const heal = (track: HealTrack, hits: number) => {
    if (hits <= 0) return
    if (track === 'physical') {
      // Erst Überzähligen Schaden, dann körperliche Kästchen heilen
      const fromOverflow = Math.min(overflow, hits)
      update({ overflow: overflow - fromOverflow, physical: Math.max(0, physical - (hits - fromOverflow)) })
    } else {
      update({ stun: Math.max(0, stun - hits) })
    }
    setOpen(false)
  }

  const status =
    overflow >= size.overflow && size.overflow > 0
      ? { text: 'Tot', cls: 'bg-red-600 text-white' }
      : overflow > 0 || physical >= size.physical
        ? { text: 'Bewusstlos & sterbend – Überzähliger Schaden läuft', cls: 'bg-red-500/20 text-red-300 border border-red-500/50' }
        : stun >= size.stun
          ? { text: 'Bewusstlos (geistiger Monitor voll)', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/50' }
          : null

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
        <div className="relative ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="rounded border border-neon/60 bg-neon/10 px-3 py-0.5 text-sm text-neon hover:bg-neon/20"
          >
            Heilen…
          </button>
          <button
            type="button"
            className="rounded border border-slate-700 px-2 py-0.5 text-xs text-slate-400 hover:border-neon hover:text-neon"
            onClick={() => update({ physical: 0, stun: 0, overflow: 0 })}
          >
            Alles heilen
          </button>
          {open && (
            <HealPopover
              methods={healMethods(c)}
              damaged={{ physical: physical > 0 || overflow > 0, stun: stun > 0 }}
              onHeal={heal}
              onClose={() => setOpen(false)}
            />
          )}
        </div>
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
    </section>
  )
}
