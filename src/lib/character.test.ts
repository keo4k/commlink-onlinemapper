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
