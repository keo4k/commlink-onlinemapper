import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { parseCharacter } from './character'
import { nameOf, sourceOf } from './catalog'
import { derivedValues, totalRewards } from './rules'

// Testet gegen die echten Charaktere aus dem lokalen Commlink-Ordner (falls vorhanden)
const dir = join(homedir(), 'CommLink6/player/myself/shadowrun6')
const files = existsSync(dir)
  ? readdirSync(dir).flatMap((id) =>
      readdirSync(join(dir, id)).filter((f) => f.endsWith('.xml')).map((f) => join(dir, id, f)),
    )
  : []

describe.skipIf(!files.length)('lokale Commlink-Charaktere', () => {
  it.each(files.map((f) => [f]))('%s lässt sich lesen und alle Verweise auflösen', (file) => {
    const c = parseCharacter(readFileSync(file, 'utf8'))
    expect(c.name).toBeTruthy()
    expect(Object.keys(c.attributes).length).toBeGreaterThan(8)
    derivedValues(c)
    const missing = [
      ...c.skills.map((s) => ['skill', s.ref]),
      ...c.qualities.map((s) => ['quality', s.ref]),
      ...c.spells.map((s) => ['spell', s.ref]),
      ...c.metaEchoes.map((s) => ['metaecho', s.ref]),
      ...c.foci.map((s) => ['focus', s.ref]),
      ...c.adeptPowers.map((s) => ['adeptpower', s.ref]),
      ...c.complexForms.map((s) => ['complexform', s.ref]),
      ...c.items.map((s) => ['item', s.ref]),
    ].filter(([p, r]) => !sourceOf(p, r))
    expect(missing).toEqual([])
  })
})

it('Soniq: bekannte Werte', () => {
  const f = files.find((x) => x.endsWith('Soniq.xml'))
  if (!f) return
  const c = parseCharacter(readFileSync(f, 'utf8'))
  expect(c.metatype).toBe('elf')
  expect(nameOf('spell', c.spells[0].ref)).toBe('Gedanken Beherrschen')
  expect(c.attributes.CHARISMA.value).toBe(8)
  expect(c.image?.startsWith('data:image/png;base64,')).toBe(true)
  console.log(JSON.stringify({ derived: derivedValues(c), rewards: totalRewards(c), karmaI: c.karmaInvested, extras: c.extras }, null, 1))
})

it('Soniq: Kampfwerte wie im Commlink-PDF und Cheat-Sheet', async () => {
  const f = files.find((x) => x.endsWith('Soniq.xml'))
  if (!f) return
  const m = await import('./combat')
  const c = parseCharacter(readFileSync(f, 'utf8'))
  const [phys, astral] = m.combatColumns(c, 'shaman')
  // PDF Seite 1, Block "Kampf"
  expect(phys).toMatchObject({ minor: 2, initiative: '8 + 1W6', attack: 4, defenseRating: 6, defensePool: 8 })
  expect(astral).toMatchObject({ minor: 4, initiative: '6 + 3W6', defenseRating: 5, defensePool: 6 })
  expect(astral.attack).toBe(14) // MAG 6 + CHA 8 (Commlink ohne Tradition: 6)
  // Fertigkeiten mit Kraftfokus: PDF "12(17)", "11(16)", "7(12)"
  expect(m.fmtPool(m.skillPoolWithFocus(c, 'conjuring')!)).toBe('12 (17)')
  expect(m.fmtPool(m.skillPoolWithFocus(c, 'sorcery')!)).toBe('11 (16)')
  expect(m.fmtPool(m.skillPoolWithFocus(c, 'enchanting')!)).toBe('7 (12)')
  // Verteidigung gegen / Aktionen
  const d = Object.fromEntries(m.defenseAgainst(c, 'shaman').map((r) => [r.label, r.value]))
  expect(d).toMatchObject({ Angriffe: '8', 'Kampfzauber, indirekt': '8', 'Kampfzauber, direkt': '10', Toxinwiderstand: '7', Schadenswiderstand: '2' })
  expect(m.counterspell(c)).toMatchObject({ base: 11, boosted: 19 }) // PDF 11, Cheat-Sheet 19
  expect(m.drainPool(c, 'shaman')?.base).toBe(16) // WIL 5 + CHA 8 + Zentrierung 3
  expect(m.monitorSize(c)).toEqual({ physical: 9, stun: 11, overflow: 4 })
  const unarmed = m.weapons(c)[0]
  expect(unarmed).toMatchObject({ attack: '4', damage: '2G' })
  expect(unarmed.pool?.base).toBe(2)
  expect(c.reputation).toBe(7)
  expect(c.karmaFree + c.karmaInvested).toBe(47)
  expect(m.woundModifier(4, 6)).toBe(-3)
})
