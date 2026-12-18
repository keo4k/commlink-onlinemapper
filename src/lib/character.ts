// Liest eine Commlink6-Charakterdatei (*.xml, Wurzelelement <sr6char>).
// Die Datei enthält nur Verweise (ref="manabolt") und Grundwerte; Namen und
// Regelwerte kommen aus dem Katalog (siehe catalog.ts).

export interface Ref {
  ref: string
  /** Stufe/Wert, falls vorhanden */
  value?: number
  /** Freitext-Entscheidungen (z. B. "Muttersprache", Name eines Kodex) */
  choices: string[]
}

export interface SkillValue extends Ref {
  specs: string[]
}

export interface ItemValue extends Ref {
  count: number
  mode?: string
  primary: boolean
  rating?: number
  accessories: ItemValue[]
}

export interface Contact {
  name: string
  type?: string
  typeName?: string
  loyalty: number
  rating: number
  description?: string
}

export interface Reward {
  date?: string
  title?: string
  gamemaster?: string
  karma: number
  nuyen: number
}

export interface Sin { id?: string; name: string; quality?: string }
export interface License { name: string; rating?: string; sin?: string }
export interface Lifestyle { ref: string; months: number; sin?: string; name?: string }
export interface HistoryEntry { date?: string; ref: string; type?: string; karma: number }

/** Unbekannte Listen, damit nichts aus der Datei verloren geht */
export interface ExtraList { tag: string; refs: Ref[] }

export interface Character {
  name: string
  realName?: string
  metatype?: string
  gender?: string
  magicOrResonance?: string
  tradition?: string
  career: boolean
  karmaFree: number
  karmaInvested: number
  nuyen: number
  /** Ruf: Summe der REPUTATION-Änderungen aus den Belohnungen */
  reputation: number
  charGen?: string
  look: { age?: string; size?: string; weight?: string; hair?: string; eyes?: string; skin?: string }
  notes?: string
  image?: string
  attributes: Record<string, { value: number; start?: number }>
  skills: SkillValue[]
  qualities: Ref[]
  spells: Ref[]
  rituals: Ref[]
  adeptPowers: Ref[]
  complexForms: Ref[]
  metaEchoes: Ref[]
  foci: Ref[]
  martialArts: Ref[]
  items: ItemValue[]
  contacts: Contact[]
  sins: Sin[]
  licenses: License[]
  lifestyles: Lifestyle[]
  rewards: Reward[]
  history: HistoryEntry[]
  extras: ExtraList[]
}

// Container-Tags, die explizit verarbeitet werden
const HANDLED = new Set([
  'lifestyles', 'asdfMap', 'chargenSettings', 'realName', 'type', 'mortype', 'qualities', 'spells',
  'metaEchoes', 'sins', 'licenses', 'contacts', 'foci', 'name', 'datasets', 'rules', 'hairColor',
  'eyeColor', 'skinColor', 'age', 'size', 'weight', 'attributes', 'skills', 'charGenUsed',
  'strictness', 'items', 'history', 'rewards', 'image', 'rituals', 'adeptPowers', 'powers',
  'complexForms', 'complexforms', 'martialArts', 'tradition', 'notes', 'backgroundNotes',
])

const num = (v: string | null | undefined, d = 0) => {
  const n = v == null ? NaN : Number(v)
  return Number.isFinite(n) ? n : d
}
const kids = (el: Element | null | undefined, tag?: string) =>
  el ? Array.from(el.children).filter((c) => !tag || c.tagName === tag) : []
const child = (el: Element, tag: string) => kids(el, tag)[0]
const text = (el: Element, tag: string) => child(el, tag)?.textContent?.trim() || undefined

function choicesOf(el: Element): string[] {
  return kids(el, 'decision')
    .map((d) => d.getAttribute('value') ?? '')
    .filter((v) => v && !/^[0-9a-f-]{36}$/i.test(v))
}

function refOf(el: Element): Ref {
  const v = el.getAttribute('value')
  return {
    ref: el.getAttribute('ref') ?? el.getAttribute('id') ?? el.tagName,
    value: v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined,
    choices: choicesOf(el),
  }
}

function list(root: Element, ...tags: string[]): Ref[] {
  for (const tag of tags) {
    const c = child(root, tag)
    if (c) return kids(c).filter((k) => k.hasAttribute('ref')).map(refOf)
  }
  return []
}

function item(el: Element): ItemValue {
  const r = refOf(el)
  // Stufe: Attribut oder (bei Commlink) eine rein numerische Auswahl
  let rating: number | undefined = el.hasAttribute('rating') ? num(el.getAttribute('rating')) : undefined
  const numeric = r.choices.findIndex((x) => /^\d+$/.test(x))
  if (rating === undefined && numeric >= 0) {
    rating = Number(r.choices[numeric])
    r.choices.splice(numeric, 1)
  }
  // Zubehör: verschachtelte <item>-Elemente (beliebige Tiefe unterhalb, aber nicht in anderen Items)
  const accessories: ItemValue[] = []
  const visit = (node: Element) => {
    for (const c of kids(node)) {
      if (c.tagName === 'item' && c.hasAttribute('ref')) accessories.push(item(c))
      else visit(c)
    }
  }
  visit(el)
  return {
    ...r,
    count: num(el.getAttribute('count'), 1),
    mode: el.getAttribute('mode') ?? undefined,
    primary: kids(el, 'flag').some((f) => f.textContent === 'PRIMARY'),
    rating,
    accessories,
  }
}

export class CharacterParseError extends Error {}

export function parseCharacter(xml: string): Character {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw new CharacterParseError('Die Datei ist kein gültiges XML.')
  const root = doc.documentElement
  if (root.tagName !== 'sr6char') {
    throw new CharacterParseError(
      `Das ist keine Shadowrun-6-Charakterdatei aus Commlink (Wurzelelement <${root.tagName}> statt <sr6char>).`,
    )
  }

  const attributes: Character['attributes'] = {}
  for (const a of kids(child(root, 'attributes'), 'attributes')) {
    const id = a.getAttribute('id')
    if (!id) continue
    const start = a.getAttribute('start')
    attributes[id] = { value: num(a.getAttribute('value')), start: start != null ? num(start) : undefined }
  }

  const skills: SkillValue[] = kids(child(root, 'skills'), 'skill').map((s) => ({
    ...refOf(s),
    specs: kids(s)
      .filter((c) => c.tagName !== 'decision' && c.hasAttribute('ref'))
      .map((c) => c.getAttribute('ref')!),
  }))

  const tradEl = child(root, 'tradition')
  const image = text(root, 'image')

  const extras: ExtraList[] = []
  for (const c of kids(root)) {
    if (HANDLED.has(c.tagName)) continue
    const refs = kids(c).filter((k) => k.hasAttribute('ref')).map(refOf)
    if (refs.length) extras.push({ tag: c.tagName, refs })
  }

  return {
    name: text(root, 'name') ?? 'Unbenannt',
    realName: text(root, 'realName'),
    metatype: root.getAttribute('meta') ?? undefined,
    gender: root.getAttribute('gender') ?? undefined,
    magicOrResonance: text(root, 'mortype'),
    tradition: tradEl?.getAttribute('ref') ?? tradEl?.textContent?.trim() ?? undefined,
    career: root.getAttribute('career') === 'true',
    karmaFree: num(root.getAttribute('karmaF')),
    karmaInvested: num(root.getAttribute('karmaI')),
    nuyen: num(root.getAttribute('nuyen')),
    reputation: Array.from(root.querySelectorAll('rewards valmod[ref="REPUTATION"]')).reduce(
      (s, v) => s + num(v.getAttribute('value')),
      0,
    ),
    charGen: text(root, 'charGenUsed'),
    look: {
      age: text(root, 'age'),
      size: text(root, 'size'),
      weight: text(root, 'weight'),
      hair: text(root, 'hairColor'),
      eyes: text(root, 'eyeColor'),
      skin: text(root, 'skinColor'),
    },
    notes: text(root, 'notes') ?? text(root, 'backgroundNotes'),
    image: image ? `data:${image.startsWith('/9j/') ? 'image/jpeg' : 'image/png'};base64,${image}` : undefined,
    attributes,
    skills,
    qualities: list(root, 'qualities'),
    spells: list(root, 'spells'),
    rituals: list(root, 'rituals'),
    adeptPowers: list(root, 'adeptPowers', 'powers'),
    complexForms: list(root, 'complexForms', 'complexforms'),
    metaEchoes: list(root, 'metaEchoes'),
    foci: list(root, 'foci'),
    martialArts: list(root, 'martialArts'),
    items: kids(child(root, 'items'), 'item').map(item),
    contacts: kids(child(root, 'contacts'), 'contact').map((c) => ({
      name: c.getAttribute('name') ?? '?',
      type: c.getAttribute('type') ?? undefined,
      typeName: c.getAttribute('typename') ?? undefined,
      loyalty: num(c.getAttribute('loy')),
      rating: num(c.getAttribute('rat')),
      description: c.getAttribute('desc') ?? c.textContent?.trim() ?? undefined,
    })),
    sins: kids(child(root, 'sins'), 'sin').map((s) => ({
      id: s.getAttribute('uniqueid') ?? undefined,
      name: s.getAttribute('name') ?? '?',
      quality: s.getAttribute('quality') ?? undefined,
    })),
    licenses: kids(child(root, 'licenses')).map((l) => ({
      name: l.getAttribute('name') ?? '?',
      rating: l.getAttribute('rating') ?? undefined,
      sin: l.getAttribute('sin') ?? undefined,
    })),
    lifestyles: kids(child(root, 'lifestyles'), 'lifestyle').map((l) => ({
      ref: l.getAttribute('ref') ?? '?',
      months: num(l.getAttribute('value'), 1),
      sin: l.getAttribute('sin') ?? undefined,
      name: l.getAttribute('name') ?? undefined,
    })),
    rewards: kids(child(root, 'rewards'), 'reward').map((r) => ({
      date: r.getAttribute('date') ?? undefined,
      title: text(r, 'title'),
      gamemaster: text(r, 'gamemaster'),
      karma: num(r.getAttribute('exp')),
      nuyen: num(r.getAttribute('money')),
    })),
    history: kids(child(root, 'history')).map((h) => ({
      date: h.getAttribute('date') ?? undefined,
      ref: h.getAttribute('ref') ?? '?',
      type: h.getAttribute('type') ?? undefined,
      karma: num(h.getAttribute('expCost')),
    })),
    extras,
  }
}
