import type { ReactNode } from 'react'
import type { Character } from '../lib/character'
import { listByPrefix, sourceOf } from '../lib/catalog'
import {
  combatColumns, counterspell, defenseActions, defenseAgainst, drainPool, fmtPool,
  initiateGrade, isMagical, powerFocus, skillPoolWithFocus, usesSpells, weapons,
} from '../lib/combat'
import { armorRating, attr, attrShort } from '../lib/rules'

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card rounded-lg border border-slate-800 bg-slate-900/60 p-4 ${className}`}>
      <h2 className="mb-3 font-mono text-xs font-semibold tracking-[0.2em] text-neon uppercase">{title}</h2>
      {children}
    </section>
  )
}
const Th = ({ children, className = '' }: { children?: ReactNode; className?: string }) => (
  <th className={`pb-1 text-left font-mono text-[10px] font-normal tracking-wider text-slate-500 uppercase ${className}`}>{children}</th>
)
const Sub = ({ children }: { children: ReactNode }) => (
  <h3 className="mt-4 mb-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">{children}</h3>
)

/** Auswahl der Tradition, wenn sie nicht in der Commlink-Datei steht */
export function TraditionSelect({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const traditions = listByPrefix('tradition')
    .filter((t) => t.entry.a?.drain2)
    .sort((a, b) => (a.entry.de ?? a.ref).localeCompare(b.entry.de ?? b.ref, 'de'))
  return (
    <select
      className={`no-print rounded border bg-slate-950 px-2 py-0.5 text-sm ${value ? 'border-slate-700' : 'border-accent text-accent'}`}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value)}
      title="Steht nicht in der Commlink-Datei – wird im Browser gemerkt"
    >
      <option value="" disabled>Tradition wählen…</option>
      {traditions.map((t) => (
        <option key={t.ref} value={t.ref}>
          {t.entry.de ?? t.entry.en ?? t.ref} (Entzug WIL + {attrShort(t.entry.a!.drain2)})
        </option>
      ))}
    </select>
  )
}

export function CombatCard({ c, tradition }: { c: Character; tradition?: string }) {
  const cols = combatColumns(c, tradition)
  const rows: { label: string; get: (col: (typeof cols)[number]) => ReactNode }[] = [
    { label: 'Nebenhandlungen', get: (x) => x.minor },
    { label: 'Initiative', get: (x) => x.initiative },
    { label: 'Angriffswert', get: (x) => x.attack },
    { label: 'Verteidigungswert', get: (x) => x.defenseRating },
    { label: 'Verteidigungspool', get: (x) => x.defensePool },
  ]
  const ws = weapons(c)
  const armor = armorRating(c.items)
  return (
    <Card title="Kampf" className="md:col-span-2">
      <table className="w-full text-sm">
        <thead>
          <tr><Th />{cols.map((x) => <Th key={x.label} className="text-right">{x.label}</Th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t border-slate-800/70">
              <td className="py-1">{r.label}</td>
              {cols.map((x) => <td key={x.label} className="text-right font-mono">{r.get(x)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 font-mono text-[10px] text-slate-500">
        Körperlich: INI REA + INT · AW REA + STR · VW KON + Panzerung · VP REA + INT
        {cols.length > 1 && ' — Astral: INI LOG + INT · AW MAG + Traditionsattribut · VW INT · VP INT + LOG'}
      </p>

      <Sub>Waffen</Sub>
      <table className="w-full text-sm">
        <thead>
          <tr><Th>Waffe</Th><Th className="text-right">Pool</Th><Th className="text-right">Schaden</Th><Th className="text-right">AW</Th><Th className="text-right">Modus</Th><Th className="text-right">Muni.</Th></tr>
        </thead>
        <tbody>
          {ws.map((w, i) => (
            <tr key={i} className="border-t border-slate-800/70" title={w.pool?.formula}>
              <td className="py-1">
                {w.name}
                {w.ref && <span className="ml-2 font-mono text-[10px] text-slate-500">{sourceOf('item', w.ref)}</span>}
              </td>
              <td className="text-right font-mono text-neon">{w.pool ? w.pool.base : '–'}</td>
              <td className="text-right font-mono">{w.damage}</td>
              <td className="text-right font-mono">{w.attack}</td>
              <td className="text-right font-mono text-slate-400">{w.mode ?? ''}</td>
              <td className="text-right font-mono text-slate-400">{w.ammo ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 font-mono text-[10px] text-slate-500">Schaden: K = körperlich, G = geistig · AW Fernkampf: nah/kurz/mittel/weit/extrem</p>

      <Sub>Panzerung</Sub>
      <p className="text-sm">
        Verteidigungswert <span className="font-mono text-neon">{attr(c, 'BODY') + armor.total}</span>
        <span className="text-slate-400"> = KON {attr(c, 'BODY')}{armor.parts.length ? ` + ${armor.parts.join(' + ')}` : ''}</span>
      </p>
    </Card>
  )
}

export function DefenseCard({ c, tradition }: { c: Character; tradition?: string }) {
  return (
    <Card title="Verteidigung">
      <Sub>Verteidigung gegen</Sub>
      <ul className="space-y-1 text-sm">
        {defenseAgainst(c, tradition).map((r) => (
          <li key={r.label} className="flex justify-between gap-2" title={r.hint}>
            <span>{r.label}<span className="ml-2 font-mono text-[10px] text-slate-500">{r.hint}</span></span>
            <span className="font-mono">{r.value}</span>
          </li>
        ))}
      </ul>
      <Sub>Verteidigungsaktionen</Sub>
      <ul className="space-y-1 text-sm">
        {defenseActions(c).map((r) => (
          <li key={r.label} className="flex justify-between gap-2" title={r.hint}>
            <span>{r.label}<span className="ml-2 font-mono text-[10px] text-slate-500">{r.hint}</span></span>
            <span className="font-mono">{r.value}</span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Spielwerte nach dem Cheat-Sheet: was man am Tisch ständig braucht */
export function QuickRefCard({ c, tradition, woundMod, children }: { c: Character; tradition?: string; woundMod: number; children?: ReactNode }) {
  const a = (id: string) => attr(c, id)
  const armor = armorRating(c.items)
  const ws = weapons(c)
  const best = [...ws].sort((x, y) => (y.pool?.base ?? 0) - (x.pool?.base ?? 0))[0]
  const athletics = c.skills.find((s) => s.ref === 'athletics')?.value ?? 0
  const dodge = a('REACTION') + a('INTUITION')

  const rows: { label: string; value: ReactNode; text: ReactNode }[] = [
    {
      label: 'Angreifen',
      value: best?.pool ? best.pool.base : '–',
      text: (
        <>
          {best?.name}: {best?.pool?.formula} · AW {best?.attack} · Schaden {best?.damage}.{' '}
          Ist dein AW um 4+ höher als der VW des Ziels, bekommst du 1 Edge (umgekehrt der Verteidiger).
        </>
      ),
    },
    {
      label: 'Ausweichen',
      value: `${dodge} / ${dodge + athletics}`,
      text: <>REA + INT; mit „Ausweichen“ (Nebenhandlung) + Athletik {athletics}. Nettoerfolge ≥ 0 des Angreifers = Treffer.</>,
    },
    {
      label: 'Rüstung',
      value: a('BODY') + armor.total,
      text: <>Verteidigungswert = KON {a('BODY')}{armor.parts.length ? ` + ${armor.parts.join(' + ')}` : ''}. Wird mit dem AW des Angreifers verglichen (Edge).</>,
    },
    {
      label: 'Schaden',
      value: a('BODY'),
      text: <>Schaden = Grundschaden der Waffe + Nettoerfolge des Angreifers. Widerstand: KON {a('BODY')} (+ Zauberpanzerung, wenn aktiv) – jeder Erfolg reduziert um 1.</>,
    },
  ]

  if (usesSpells(c)) {
    const sorc = skillPoolWithFocus(c, 'sorcery')
    const conj = skillPoolWithFocus(c, 'conjuring')
    const drain = drainPool(c, tradition)
    const cs = counterspell(c)
    const focus = powerFocus(c)
    if (sorc) {
      rows.push({
        label: 'Zaubern',
        value: fmtPool(sorc),
        text: <>MAG + Hexerei{focus ? ` + Kraftfokus ${focus}` : ''}. Wirkung = Nettoerfolge (+ Aufstufen: mehr Entzug für mehr Effekt).</>,
      })
    }
    if (conj) {
      rows.push({
        label: 'Beschwören',
        value: fmtPool(conj),
        text: <>MAG + Beschwören{focus ? ` + Kraftfokus ${focus}` : ''}. Vergleichsprobe gegen Kraftstufe × 2 des Geistes; Nettoerfolge = Dienste.</>,
      })
    }
    rows.push({
      label: 'Entzug',
      value: drain ? drain.base : '?',
      text: drain ? (
        <>{drain.formula}. Zauber: Entzugswert des Zaubers (+ Aufstufen). Beschwören: Entzug = Erfolge des Geistes.</>
      ) : (
        <span className="text-accent">Tradition oben im Kopfbereich wählen – sie steht nicht in der Commlink-Datei.</span>
      ),
    })
    rows.push({
      label: 'Spruchabwehr',
      value: fmtPool(cs),
      text: <>Aktiv (Haupthandlung): {cs.formula}. Passiv: direkte Kampfzauber WIL + INT {a('WILLPOWER') + a('INTUITION')}, indirekte REA + WIL {a('REACTION') + a('WILLPOWER')}.</>,
    })
  }

  return (
    <Card title="Spielwerte" className="self-start xl:col-span-2">
      {woundMod < 0 && (
        <p className="mb-2 rounded bg-accent/15 px-2 py-1 text-sm text-accent">
          Wundmodifikator {woundMod} auf alle Proben – in den Werten unten noch nicht abgezogen.
        </p>
      )}
      <div className="gap-6 text-sm xl:columns-2">
        {rows.map((r) => (
          <div key={r.label} className="mb-2 grid break-inside-avoid grid-cols-[6.5rem_4.5rem_1fr] items-baseline gap-2 border-b border-slate-800/70 pb-2">
            <div className="font-semibold">{r.label}</div>
            <div className="text-right font-mono text-lg whitespace-nowrap text-neon">{r.value}</div>
            <div className="text-xs text-slate-400">{r.text}</div>
          </div>
        ))}
        {children && (
          <div className="break-inside-avoid">
            <h3 className="mb-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">Weitere Werte</h3>
            {children}
          </div>
        )}
        </div>
      {isMagical(c) && initiateGrade(c) > 0 && (
        <p className="mt-3 font-mono text-[10px] text-slate-500">
          Initiatengrad {initiateGrade(c)} (aus der Anzahl der Metamagien abgeleitet)
        </p>
      )}
    </Card>
  )
}

