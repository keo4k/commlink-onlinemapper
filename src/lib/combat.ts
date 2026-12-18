// Kampf-, Magie- und Zustandswerte nach SR6 (Formeln wie in Commlink6,
// siehe CalculateDerivedAttributes.java) plus die Spielwerte aus dem Cheat-Sheet.
import type { Character } from './character'
import { lookup, nameOf } from './catalog'
import { armorRating, attr, attrShort } from './rules'

export interface Pool {
  /** Grundpool ohne Fokus */
  base: number
  /** Pool inkl. Fokus/Boni, falls abweichend */
  boosted?: number
  formula: string
}

const fmtPool = (p: Pool) => (p.boosted !== undefined && p.boosted !== p.base ? `${p.base} (${p.boosted})` : String(p.base))
export { fmtPool }

export const skillRank = (c: Character, ref: string) => c.skills.find((s) => s.ref === ref)?.value ?? 0

/** Fertigkeitspool; ungeübt (Stufe 0) = Attribut − 1, falls die Fertigkeit ungeübt nutzbar ist */
export function skillPool(c: Character, ref: string, attrOverride?: string): Pool | null {
  const def = lookup('skill', ref)?.a
  const attrId = attrOverride ?? def?.attr
  if (!attrId) return null
  const rank = skillRank(c, ref)
  const a = attr(c, attrId)
  const name = nameOf('skill', ref)
  if (rank > 0) return { base: rank + a, formula: `${name} ${rank} + ${attrShort(attrId)} ${a}` }
  if (def?.untr === 'n') return null
  return { base: Math.max(0, a - 1), formula: `${attrShort(attrId)} ${a} − 1 (ungeübt)` }
}

// ---------- Magie ----------
export const isMagical = (c: Character) => attr(c, 'MAGIC') > 0
export const usesSpells = (c: Character) =>
  isMagical(c) && ['magician', 'aspectedmagician', 'mysticadept'].includes(c.magicOrResonance ?? '')

/** Initiatengrad ≈ Anzahl gelernter Metamagien (pro Initiation eine) */
export const initiateGrade = (c: Character) => (isMagical(c) ? c.metaEchoes.length : 0)
export const hasMetamagic = (c: Character, ref: string) => c.metaEchoes.some((m) => m.ref === ref)

/** Kraftfokus: Bonus auf alle magischen Fertigkeiten (außer Astral) */
export function powerFocus(c: Character): number {
  return c.foci.filter((f) => f.ref === 'power_focus').reduce((m, f) => Math.max(m, f.value ?? 0), 0)
}
export const FOCUS_SKILLS = new Set(['sorcery', 'conjuring', 'enchanting'])

/** Fertigkeitspool inkl. Kraftfokus für magische Fertigkeiten */
export function skillPoolWithFocus(c: Character, ref: string): Pool | null {
  const p = skillPool(c, ref)
  if (!p) return null
  const focus = FOCUS_SKILLS.has(ref) ? powerFocus(c) : 0
  return focus ? { ...p, boosted: p.base + focus, formula: `${p.formula} (+ Kraftfokus ${focus})` } : p
}

/** Traditionsattribut (Entzug); aus der Datei oder vom Spieler gewählt */
export function traditionAttr(traditionRef?: string): string | undefined {
  if (!traditionRef) return undefined
  return lookup('tradition', traditionRef)?.a?.drain2
}

export function drainPool(c: Character, traditionRef?: string): Pool | null {
  if (!usesSpells(c)) return null
  const tAttr = traditionAttr(traditionRef)
  if (!tAttr) return null
  const wil = attr(c, 'WILLPOWER')
  const t = attr(c, tAttr)
  const grade = hasMetamagic(c, 'centering') ? initiateGrade(c) : 0
  const base = wil + t + grade
  return {
    base,
    formula: `WIL ${wil} + ${attrShort(tAttr)} ${t}${grade ? ` + Zentrierung ${grade}` : ''}`,
  }
}

// ---------- Kampf ----------
export interface CombatColumn {
  label: string
  minor: number
  initiative: string
  attack: number
  defenseRating: number
  defensePool: number
}

export function combatColumns(c: Character, traditionRef?: string): CombatColumn[] {
  const a = (id: string) => attr(c, id)
  const armor = armorRating(c.items)
  const cols: CombatColumn[] = [
    {
      label: 'Körperlich',
      minor: 1 + 1,
      initiative: `${a('REACTION') + a('INTUITION')} + 1W6`,
      attack: a('REACTION') + a('STRENGTH'),
      defenseRating: a('BODY') + armor.total,
      defensePool: a('REACTION') + a('INTUITION'),
    },
  ]
  if (isMagical(c)) {
    const tAttr = traditionAttr(traditionRef)
    const isAdept = c.magicOrResonance === 'adept'
    cols.push({
      label: 'Astral',
      minor: 1 + 3,
      initiative: `${a('LOGIC') + a('INTUITION')} + 3W6`,
      attack: a('MAGIC') + (isAdept ? a('BODY') : tAttr ? a(tAttr) : 0),
      defenseRating: a('INTUITION'),
      defensePool: a('INTUITION') + a('LOGIC'),
    })
  }
  return cols
}

export interface Weapon {
  name: string
  pool: Pool | null
  /** Angriffswerte pro Entfernung (nah/kurz/mittel/weit/extrem) */
  attack: string
  damage: string
  mode?: string
  ammo?: string
  ref?: string
}

/** P/S (englisch) -> K/G (deutsch) */
export const germanDamage = (d: string) => d.replace(/(\d+)P/g, '$1K').replace(/(\d+)S/g, '$1G')

export function weapons(c: Character): Weapon[] {
  const out: Weapon[] = [
    {
      name: 'Waffenlos',
      pool: skillPool(c, 'close_combat'),
      attack: String(attr(c, 'REACTION') + attr(c, 'STRENGTH')),
      damage: '2G',
    },
  ]
  const visit = (items: Character['items']) => {
    for (const it of items) {
      const a = lookup('item', it.ref)?.a
      if (a?.dmg) {
        const melee = a.skill === 'close_combat'
        const ar = (a.attack ?? '').split(',').map((x) => x.trim() || '–')
        // Nahkampf: Angriffswert + STR (SR6 Seattle-Edition, wie Commlink)
        const attack = melee
          ? String(Number(ar[0] || 0) + attr(c, 'STRENGTH'))
          : ar.slice(0, 5).join('/')
        out.push({
          name: nameOf('item', it.ref),
          pool: a.skill ? skillPool(c, a.skill) : null,
          attack,
          damage: germanDamage(a.dmg),
          mode: a.mode,
          ammo: a.ammo,
          ref: it.ref,
        })
      }
      visit(it.accessories)
    }
  }
  visit(c.items)
  return out
}

// ---------- Verteidigung ----------
export interface Row { label: string; value: string; hint?: string }

export function defenseAgainst(c: Character, traditionRef?: string): Row[] {
  const a = (id: string) => attr(c, id)
  const rows: Row[] = [
    { label: 'Angriffe', value: String(a('REACTION') + a('INTUITION')), hint: 'REA + INT' },
    { label: 'Kampfzauber, indirekt', value: String(a('REACTION') + a('WILLPOWER')), hint: 'REA + WIL' },
    { label: 'Kampfzauber, direkt', value: String(a('WILLPOWER') + a('INTUITION')), hint: 'WIL + INT' },
    { label: 'Manipulation (geistig)', value: String(a('WILLPOWER') + a('LOGIC')), hint: 'WIL + LOG' },
    { label: 'Illusion', value: String(a('LOGIC') + a('INTUITION')), hint: 'LOG + INT' },
    { label: 'Toxinwiderstand', value: String(a('BODY') + a('WILLPOWER')), hint: 'KON + WIL' },
    { label: 'Schadenswiderstand', value: String(a('BODY')), hint: 'KON (+ Zauberpanzerung)' },
  ]
  const drain = drainPool(c, traditionRef)
  if (usesSpells(c)) rows.push({ label: 'Entzugswiderstand', value: drain ? String(drain.base) : '?', hint: drain?.formula ?? 'Tradition wählen' })
  return rows
}

export function defenseActions(c: Character): Row[] {
  const rows: Row[] = [
    { label: 'Blocken (Neben)', value: `+${skillRank(c, 'close_combat')}`, hint: '+ Nahkampf' },
    { label: 'Ausweichen (Neben)', value: `+${skillRank(c, 'athletics')}`, hint: '+ Athletik' },
    { label: 'Volle Deckung (Neben)', value: '+2' },
    { label: 'Volle Abwehr (Haupt)', value: `+${attr(c, 'WILLPOWER')}`, hint: '+ WIL' },
  ]
  if (usesSpells(c)) {
    const p = counterspell(c)
    rows.push({ label: 'Zauberabwehr (Haupt)', value: fmtPool(p), hint: p.formula })
  }
  return rows
}

/** Aktive Spruchabwehr: MAG + Hexerei (+ Kraftfokus) (+ Abschirmung = Initiatengrad) */
export function counterspell(c: Character): Pool {
  const mag = attr(c, 'MAGIC')
  const sorc = skillRank(c, 'sorcery')
  const focus = powerFocus(c)
  const shield = hasMetamagic(c, 'shielding') ? initiateGrade(c) : 0
  return {
    base: mag + sorc,
    boosted: mag + sorc + focus + shield,
    formula: `MAG ${mag} + Hexerei ${sorc}${focus ? ` + Kraftfokus ${focus}` : ''}${shield ? ` + Abschirmung ${shield}` : ''}`,
  }
}

// ---------- Zustandsmonitor ----------
export interface Monitor { physical: number; stun: number; overflow: number }

export function monitorSize(c: Character): Monitor {
  return {
    physical: 8 + Math.ceil(attr(c, 'BODY') / 2),
    stun: 8 + Math.ceil(attr(c, 'WILLPOWER') / 2),
    overflow: attr(c, 'BODY') * 2,
  }
}

/** Wundmodifikator: −1 je 3 Kästchen, körperlich und geistig zusammengezählt */
export const woundModifier = (physical: number, stun: number) =>
  -(Math.floor(physical / 3) + Math.floor(stun / 3))

export type HealTrack = 'physical' | 'stun'

export interface HealMethod {
  id: 'natural' | 'firstaid' | 'medkit' | 'streetdoc' | 'spell'
  label: string
  /** welche Monitore geheilt werden können */
  tracks: HealTrack[]
  /** eigener Würfelpool je Monitor (fehlt, wenn jemand anderes würfelt) */
  pool?: Partial<Record<HealTrack, string>>
  note: string
  /** MedKit: Stufe ist einstellbar */
  rating?: number
}

/** Stufe eines MedKits im Inventar (falls vorhanden) */
export function medkitRating(c: Character): number | undefined {
  let best: number | undefined
  const visit = (items: Character['items']) => {
    for (const it of items) {
      if (/medkit/.test(it.ref) && !/supplies|refill|pouch/.test(it.ref)) best = Math.max(best ?? 0, it.rating ?? it.value ?? 1)
      visit(it.accessories)
    }
  }
  visit(c.items)
  return best
}

export function healMethods(c: Character): HealMethod[] {
  const a = (id: string) => attr(c, id)
  const biotech = skillPool(c, 'biotech')
  const firstAid = biotech ? String(biotech.base) : undefined
  const kit = medkitRating(c)
  const spell = c.spells.some((s) => s.ref === 'heal') ? skillPoolWithFocus(c, 'sorcery') : null
  return [
    {
      id: 'natural',
      label: 'Natürlich',
      tracks: ['stun', 'physical'],
      pool: { stun: String(a('BODY') + a('WILLPOWER')), physical: String(a('BODY') * 2) },
      note: 'Geistig: KON + WIL, eine Probe je Stunde Ruhe. Körperlich: KON × 2, eine Probe je 24 Stunden Ruhe. Jeder Erfolg heilt 1 Kästchen.',
    },
    {
      id: 'firstaid',
      label: 'Erste Hilfe',
      tracks: ['physical', 'stun'],
      pool: firstAid ? { physical: firstAid, stun: firstAid } : undefined,
      note: `${biotech ? biotech.formula : 'Biotech + LOG (Charakter hat kein Biotech – Pool des Helfers)'}. Nur kurz nach der Verwundung, einmal pro Verletzung. Jeder Erfolg heilt 1 Kästchen.`,
    },
    {
      id: 'medkit',
      label: 'MedKit',
      tracks: ['physical', 'stun'],
      pool: firstAid ? { physical: firstAid, stun: firstAid } : undefined,
      rating: kit ?? 3,
      note: `Erste Hilfe mit MedKit: Biotech + LOG + MedKit-Stufe${kit ? ` (MedKit Stufe ${kit} im Inventar)` : ''}. Jeder Erfolg heilt 1 Kästchen.`,
    },
    {
      id: 'streetdoc',
      label: 'StreetDoc',
      tracks: ['physical', 'stun'],
      note: 'Ärztliche Versorgung (StreetDoc, Klinik, DocWagon): Der Arzt würfelt, trag seine Erfolge ein.',
    },
    {
      id: 'spell',
      label: 'Heilzauber',
      tracks: ['physical'],
      pool: spell ? { physical: fmtPool(spell) } : undefined,
      note: spell
        ? `Heilen: ${spell.formula}. Heilt nur körperlichen Schaden, jeder Erfolg 1 Kästchen.`
        : 'Ein anderer Magier zaubert „Heilen“: trag seine Erfolge ein. Heilt nur körperlichen Schaden.',
    },
  ]
}
