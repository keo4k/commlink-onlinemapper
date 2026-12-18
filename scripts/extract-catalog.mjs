// Liest die Spieldaten aus dem Commlink6-Repo (_source/Commlink6) und erzeugt
// src/data/catalog.json mit Namen (de/en), Seitenzahlen, Quellenbuch und den
// wichtigsten Werten. Beschreibungstexte werden bewusst NICHT übernommen.
//
// Aufruf: npm run catalog  (vorher: _source/Commlink6 per git sparse clone holen)
import { readFileSync, readdirSync, existsSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { XMLParser } from 'fast-xml-parser'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const DATA = join(root, '_source/Commlink6/SR6_Data/src/main/resources/de/rpgframework/shadowrun6/data')
const OUT = join(root, 'src/data/catalog.json')

if (!existsSync(DATA)) {
  console.error(`Datenordner fehlt: ${DATA}\nSiehe README (git sparse clone).`)
  process.exit(1)
}

// Präfixe aus den .properties, die wir als Namen übernehmen
const PREFIXES = new Set([
  'item', 'quality', 'spell', 'metaecho', 'adeptpower', 'complexform', 'metatype', 'skill',
  'focus', 'mentorspirit', 'tradition', 'lifestyle', 'contacttype', 'critterpower', 'ritual',
  'martialart', 'technique', 'mor', 'licensetype', 'ammotype', 'lifemod', 'itemmod', 'action',
  'sense', 'spirit', 'sprite', 'spritepower', 'echo',
])
// XML-Tag -> Präfix (wenn abweichend)
const TAG_PREFIX = { power: 'adeptpower' }
const XML_TAGS = new Set([
  'item', 'spell', 'quality', 'skill', 'metaecho', 'power', 'complexform', 'focus', 'mentorspirit',
  'tradition', 'lifestyle', 'metatype', 'critterpower', 'ritual', 'martialart',
])
// Attribute, die wir aus den XML-Daten übernehmen (pro Präfix)
const KEEP_ATTRS = {
  item: ['type', 'subtype', 'avail', 'price', 'ess'],
  spell: ['cat', 'range', 'type', 'dur', 'drain', 'dmg'],
  quality: ['karma', 'pos', 'type'],
  skill: ['attr', 'type', 'untr'],
  adeptpower: ['cost', 'lvl'],
  complexform: ['fading', 'dur'],
  focus: ['karma'],
  metaecho: ['type'],
  ritual: ['threshold'],
  tradition: ['drain1', 'drain2'],
}

// ---------- Java-.properties parsen ----------
function parseProperties(text) {
  const out = {}
  const lines = text.replace(/^﻿/, '').split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/^[ \t\f]+/, '')
    if (!line || line[0] === '#' || line[0] === '!') continue
    // Fortsetzungszeilen (ungerade Anzahl Backslashes am Ende)
    while (/(^|[^\\])(\\\\)*\\$/.test(line) && i + 1 < lines.length) {
      line = line.slice(0, -1) + lines[++i].replace(/^[ \t\f]+/, '')
    }
    let k = 0, key = ''
    while (k < line.length) {
      const c = line[k]
      if (c === '\\') { key += line[k] + (line[k + 1] ?? ''); k += 2; continue }
      if (c === '=' || c === ':' || c === ' ' || c === '\t' || c === '\f') break
      key += c; k++
    }
    while (k < line.length && /[ \t\f]/.test(line[k])) k++
    if (line[k] === '=' || line[k] === ':') k++
    while (k < line.length && /[ \t\f]/.test(line[k])) k++
    out[unescape(key)] = unescape(line.slice(k)).trim()
  }
  return out
}
function unescape(s) {
  return s.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, e) => {
    if (e[0] === 'u' && e.length === 5) return String.fromCharCode(parseInt(e.slice(1), 16))
    return { n: '\n', t: '\t', r: '\r', f: '\f' }[e] ?? e
  })
}

// ---------- Sammeln ----------
const books = {}
const entries = {}
const entry = (key) => (entries[key] ??= {})

const bookDirs = readdirSync(DATA, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== 'icons' && d.name !== 'placeholder')
  .map((d) => d.name)

for (const book of bookDirs) {
  const i18n = join(DATA, book, 'i18n')
  if (!existsSync(i18n)) continue
  // Hauptdatei des Buchs zuerst, danach Teil-Datensätze (z. B. core_berlin = Schattenleben: Berlin)
  const base = (f) => f.replace(/(_de)?\.properties$/, '')
  const files = readdirSync(i18n)
    .filter((f) => f.endsWith('.properties'))
    .sort((x, y) => Number(base(x) !== book) - Number(base(y) !== book) || x.localeCompare(y))
  // Englisch = Dateien ohne Sprachsuffix, Deutsch = *_de
  for (const f of files) {
    const lang = /_de\.properties$/.test(f) ? 'de' : /_[a-z]{2}\.properties$/.test(f) ? null : 'en'
    if (!lang) continue
    const dataset = base(f)
    const props = parseProperties(readFileSync(join(i18n, f), 'utf8'))
    if (props['dataset.name']) {
      const b = (books[dataset] ??= {})
      b[lang] ??= props['dataset.name']
      if (props['dataset.name.short']) b[lang + 'Short'] ??= props['dataset.name.short']
    }
    for (const [key, value] of Object.entries(props)) {
      const parts = key.split('.')
      if (!PREFIXES.has(parts[0]) || !value) continue
      let id = null, isPage = false
      if (parts.length === 2) id = key
      else if (parts.length === 3 && parts[2] === 'page') { id = parts[0] + '.' + parts[1]; isPage = true }
      else if (parts.length === 4 && (parts[2] === 'skillspec' || parts[2] === 'variant')) id = key
      if (!id) continue
      const e = entry(id)
      if (isPage) {
        const page = parseInt(value, 10)
        if (!Number.isNaN(page)) e[lang === 'de' ? 'p' : 'pe'] ??= page
      } else {
        e[lang] ??= value
        if (parts.length === 2) e.b ??= dataset
      }
    }
  }
}

// ---------- XML-Daten: Werte ----------
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', isArray: (_name, _path, _leaf, isAttr) => !isAttr })
function walk(node, tag) {
  if (Array.isArray(node)) { node.forEach((n) => walk(n, tag)); return }
  if (!node || typeof node !== 'object') return
  if (XML_TAGS.has(tag) && typeof node.id === 'string') {
    const prefix = TAG_PREFIX[tag] ?? tag
    const key = `${prefix}.${node.id}`
    const e = entries[key]
    if (e) {
      const a = (e.a ??= {})
      for (const attr of KEEP_ATTRS[prefix] ?? []) {
        if (typeof node[attr] === 'string' && a[attr] === undefined) a[attr] = node[attr]
      }
      const armor = node.armor?.[0]
      if (armor?.rating !== undefined) a.armor = armor.rating
      if (armor?.social !== undefined) a.social = armor.social
      // Waffenwerte (auch Implantat-Waffen über <alternate mode="WEAPON">)
      const weapon = node.weapon?.[0] ?? node.alternate?.find?.((x) => x.mode === 'WEAPON')?.weapon?.[0]
      if (weapon?.dmg !== undefined) {
        a.dmg = weapon.dmg
        if (weapon.attack !== undefined) a.attack = weapon.attack
        if (weapon.skill !== undefined) a.skill = weapon.skill
        if (weapon.mode !== undefined) a.mode = weapon.mode
        if (weapon.ammo !== undefined) a.ammo = weapon.ammo
      }
      const ess = node.attrdef?.find?.((d) => d.id === 'ESSENCECOST')
      if (ess?.value !== undefined && a.ess === undefined) a.ess = ess.value
      if (!Object.keys(a).length) delete e.a
    }
  }
  for (const [k, v] of Object.entries(node)) if (typeof v === 'object') walk(v, k)
}
for (const book of bookDirs) {
  const dir = join(DATA, book, 'data')
  if (!existsSync(dir)) continue
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.xml'))) {
    try {
      walk(parser.parse(readFileSync(join(dir, f), 'utf8')), '')
    } catch (err) {
      console.warn(`Übersprungen: ${book}/data/${f}: ${err.message}`)
    }
  }
}

mkdirSync(dirname(OUT), { recursive: true })
const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)))
writeFileSync(OUT, JSON.stringify({ books, entries: sorted }))
const counts = {}
for (const k of Object.keys(sorted)) counts[k.split('.')[0]] = (counts[k.split('.')[0]] ?? 0) + 1
console.log(`${Object.keys(sorted).length} Einträge, ${Object.keys(books).length} Bücher -> ${OUT}`)
console.log(counts)
