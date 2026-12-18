// Abgeleitete Werte nach SR6-Grundregelwerk und deutsche Bezeichnungen.
import type { Character, ItemValue } from './character'
import { lookup } from './catalog'

export const ATTRIBUTES: { id: string; name: string; short: string }[] = [
  { id: 'BODY', name: 'Konstitution', short: 'KON' },
  { id: 'AGILITY', name: 'Geschicklichkeit', short: 'GES' },
  { id: 'REACTION', name: 'Reaktion', short: 'REA' },
  { id: 'STRENGTH', name: 'Stärke', short: 'STR' },
  { id: 'WILLPOWER', name: 'Willenskraft', short: 'WIL' },
  { id: 'LOGIC', name: 'Logik', short: 'LOG' },
  { id: 'INTUITION', name: 'Intuition', short: 'INT' },
  { id: 'CHARISMA', name: 'Charisma', short: 'CHA' },
  { id: 'EDGE', name: 'Edge', short: 'EDG' },
  { id: 'MAGIC', name: 'Magie', short: 'MAG' },
  { id: 'RESONANCE', name: 'Resonanz', short: 'RES' },
]
export const attrShort = (id: string) => ATTRIBUTES.find((a) => a.id === id)?.short ?? id

export const attr = (c: Character, id: string) => c.attributes[id]?.value ?? 0

export interface Derived {
  label: string
  value: string
  hint?: string
}

/** Panzerung: beste Körperpanzerung + Helme/Schilde (SR6 GRW: nur eine Körperpanzerung zählt) */
export function armorRating(items: ItemValue[]): { total: number; parts: string[] } {
  let body = 0
  let bodyName = ''
  let extra = 0
  const parts: string[] = []
  for (const it of items) {
    const e = lookup('item', it.ref)
    const rating = Number(e?.a?.armor)
    if (!Number.isFinite(rating) || rating <= 0) continue
    const name = e?.de ?? e?.en ?? it.ref
    if (e?.a?.subtype === 'ARMOR_BODY') {
      if (rating > body) { body = rating; bodyName = name }
    } else {
      extra += rating
      parts.push(`${name} +${rating}`)
    }
  }
  if (bodyName) parts.unshift(`${bodyName} ${body}`)
  return { total: body + extra, parts }
}

/** Essenzverlust aus Cyber-/Bioware (Grade wie Alpha/Beta werden nicht berücksichtigt) */
export function essence(items: ItemValue[]): number {
  let loss = 0
  const add = (it: ItemValue) => {
    const raw = lookup('item', it.ref)?.a?.ess
    if (raw) {
      const rating = it.rating ?? it.value ?? 1
      const m = raw.match(/^\$RATING(?:\*([\d.]+))?$/)
      const v = m ? rating * Number(m[1] ?? 1) : Number(raw)
      if (Number.isFinite(v)) loss += v * (it.count || 1)
    }
    it.accessories.forEach(add)
  }
  items.forEach(add)
  return Math.round((6 - loss) * 100) / 100
}

export function derivedValues(c: Character): Derived[] {
  const a = (id: string) => attr(c, id)
  const armor = armorRating(c.items)
  const out: Derived[] = [
    { label: 'Initiative', value: `${a('REACTION') + a('INTUITION')} + 1W6`, hint: 'REA + INT' },
  ]
  if (a('MAGIC') > 0) {
    out.push({ label: 'Astrale Initiative', value: `${a('INTUITION') * 2} + 2W6`, hint: 'INT × 2' })
  }
  out.push(
    { label: 'Körperl. Zustandsmonitor', value: String(8 + Math.ceil(a('BODY') / 2)), hint: '8 + KON/2' },
    { label: 'Geistiger Zustandsmonitor', value: String(8 + Math.ceil(a('WILLPOWER') / 2)), hint: '8 + WIL/2' },
    {
      label: 'Verteidigungswert',
      value: String(a('BODY') + armor.total),
      hint: `KON ${a('BODY')}${armor.parts.length ? ' + ' + armor.parts.join(', ') : ''}`,
    },
    { label: 'Verteidigungsprobe', value: String(a('REACTION') + a('INTUITION')), hint: 'REA + INT' },
    { label: 'Selbstbeherrschung', value: String(a('WILLPOWER') + a('CHARISMA')), hint: 'WIL + CHA' },
    { label: 'Menschenkenntnis', value: String(a('WILLPOWER') + a('INTUITION')), hint: 'WIL + INT' },
    { label: 'Erinnerungsvermögen', value: String(a('LOGIC') + a('INTUITION')), hint: 'LOG + INT' },
    { label: 'Heben/Tragen', value: String(a('BODY') + a('WILLPOWER')), hint: 'KON + WIL' },
    { label: 'Essenz', value: essence(c.items).toFixed(2).replace('.', ','), hint: '6 − Implantate (ohne Grad)' },
  )
  return out
}

export function totalRewards(c: Character) {
  return c.rewards.reduce((s, r) => ({ karma: s.karma + r.karma, nuyen: s.nuyen + r.nuyen }), { karma: 0, nuyen: 0 })
}

// ---------- Bezeichnungen ----------
export const LABELS: Record<string, Record<string, string>> = {
  gender: { MALE: 'männlich', FEMALE: 'weiblich', DIVERSE: 'divers', UNKNOWN: '–' },
  spellCat: {
    COMBAT: 'Kampfzauber', DETECTION: 'Wahrnehmungszauber', HEALTH: 'Heilzauber',
    ILLUSION: 'Illusionszauber', MANIPULATION: 'Manipulationszauber',
  },
  spellType: { MANA: 'M', PHYSICAL: 'P' },
  spellRange: {
    LINE_OF_SIGHT: 'BF', LINE_OF_SIGHT_AREA: 'BF (F)', TOUCH: 'B', SELF: 'S', SELF_AREA: 'S (F)',
    SPECIAL: 'Spezial',
  },
  spellDur: { INSTANTANEOUS: 'S', SUSTAINED: 'A', PERMANENT: 'P', LIMITED: 'L', SPECIAL: 'Spezial' },
  dmg: { PHYSICAL: 'K', STUN: 'G' },
  itemMode: { CARRIED: '', VIRTUAL: 'virtuell', EMBEDDED: 'eingebaut', IMPLANTED: 'implantiert' },
  contactType: {
    STREET: 'Straße', CORPORATE: 'Konzern', CRIMINAL: 'Kriminell', GOVERNMENT: 'Regierung',
    MAGICAL: 'Magie', MATRIX: 'Matrix', MEDIA: 'Medien', MILITARY: 'Militär', POLICE: 'Polizei',
  },
  sinQuality: {
    ANYONE: 'Stufe 1', ROUGH_MATCH: 'Stufe 2', GOOD_MATCH: 'Stufe 3', SUPERFICIALLY_PLAUSIBLE: 'Stufe 4',
    HIGHLY_PLAUSIBLE: 'Stufe 5', SECOND_LIFE: 'Stufe 6', REAL_SIN: 'echte SIN', CRIMINAL_SIN: 'kriminelle SIN',
  },
  charGen: { prio: 'Prioritäten', sum: 'Summe zu Zehn', point: 'Punktekauf', karma: 'Karma', lifepath: 'Lebensmodule' },
  historyType: {
    SPELL: 'Zauber', METAECHO: 'Metamagie/Echo', ATTRIBUTE: 'Attribut', SKILL: 'Fertigkeit', QUALITY: 'Gabe/Handicap',
    ADEPT_POWER: 'Adeptenkraft', COMPLEX_FORM: 'Komplexe Form', RITUAL: 'Ritual', FOCUS: 'Fokus',
    SPECIALIZATION: 'Spezialisierung', KNOWLEDGE: 'Wissen', LANGUAGE: 'Sprache',
    CARRIED: 'Ausrüstung', VIRTUAL: 'Ausrüstung', EMBEDDED: 'Ausrüstung', IMPLANTED: 'Implantat',
  },
}
export const label = (group: string, key?: string) => (key ? LABELS[group]?.[key] ?? key : '')

// Auswahlwerte (z. B. Allergie "uncommon, moderate", Zauberspeicherfokus "ILLUSION")
const CHOICES: Record<string, string> = {
  common: 'häufig', uncommon: 'selten', mild: 'leicht', moderate: 'mittel', severe: 'schwer',
  COMBAT: 'Kampf', DETECTION: 'Wahrnehmung', HEALTH: 'Heilung', ILLUSION: 'Illusion', MANIPULATION: 'Manipulation',
}
export const choiceLabel = (v: string) => CHOICES[v] ?? v

/** Präfix im Katalog für einen History-Typ */
export const HISTORY_PREFIX: Record<string, string> = {
  SPELL: 'spell', METAECHO: 'metaecho', SKILL: 'skill', QUALITY: 'quality', ADEPT_POWER: 'adeptpower',
  COMPLEX_FORM: 'complexform', RITUAL: 'ritual', FOCUS: 'focus',
  CARRIED: 'item', VIRTUAL: 'item', EMBEDDED: 'item', IMPLANTED: 'item',
}
