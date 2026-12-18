import type { ReactNode } from 'react'
import type { Character, ItemValue, Ref } from '../lib/character'
import { bookName, lookup, nameOf, sourceOf } from '../lib/catalog'
import { ATTRIBUTES, HISTORY_PREFIX, attr, attrShort, choiceLabel, derivedValues, label, totalRewards } from '../lib/rules'
import { fmtPool, initiateGrade, monitorSize, skillPoolWithFocus, usesSpells, woundModifier } from '../lib/combat'
import { useCharState } from '../lib/useCharState'
import { ConditionMonitor } from './ConditionMonitor'
import { CombatCard, DefenseCard, QuickRefCard, TraditionSelect } from './CombatCards'

const SPELL_ORDER = ['COMBAT', 'DETECTION', 'HEALTH', 'ILLUSION', 'MANIPULATION']

const nf = new Intl.NumberFormat('de-DE')
const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString('de-DE') : '')

function Card({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card rounded-lg border border-slate-800 bg-slate-900/60 p-4 ${className}`}>
      <h2 className="mb-3 font-mono text-xs font-semibold tracking-[0.2em] text-neon uppercase">{title}</h2>
      {children}
    </section>
  )
}

function Source({ prefix, refId }: { prefix: string; refId: string }) {
  const s = sourceOf(prefix, refId)
  if (!s) return null
  return (
    <span className="ml-2 font-mono text-[10px] text-slate-500" title={bookName(prefix, refId)}>
      {s}
    </span>
  )
}

function Name({ prefix, r }: { prefix: string; r: Ref }) {
  // Stufe steht schon daneben – nicht doppelt als Auswahl anzeigen
  const choices = r.choices.filter((x) => x !== String(r.value)).map(choiceLabel)
  return (
    <>
      {nameOf(prefix, r.ref)}
      {choices.length > 0 && <span className="text-slate-400"> ({choices.join(', ')})</span>}
    </>
  )
}

function Empty() {
  return <p className="text-sm text-slate-500">–</p>
}

function RefList({ prefix, refs, showValue = 'Stufe' }: { prefix: string; refs: Ref[]; showValue?: string }) {
  if (!refs.length) return <Empty />
  return (
    <ul className="space-y-1 text-sm">
      {refs.map((r, i) => (
        <li key={i} className="flex items-baseline justify-between gap-2">
          <span>
            <Name prefix={prefix} r={r} />
            <Source prefix={prefix} refId={r.ref} />
          </span>
          {r.value !== undefined && (
            <span className="font-mono text-slate-300">
              {showValue} {r.value}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}

function Th({ children, className = '' }: { children?: ReactNode; className?: string }) {
  return <th className={`pb-1 text-left font-mono text-[10px] font-normal tracking-wider text-slate-500 uppercase ${className}`}>{children}</th>
}

function ItemRow({ it, depth = 0 }: { it: ItemValue; depth?: number }) {
  const e = lookup('item', it.ref)
  const details = [
    e?.a?.armor && `Panzerung ${e.a.armor}`,
    it.rating !== undefined && `Stufe ${it.rating}`,
    label('itemMode', it.mode),
    ...it.choices.map(choiceLabel),
  ].filter(Boolean)
  return (
    <>
      <li className="flex items-baseline justify-between gap-2 text-sm" style={{ paddingLeft: depth * 16 }}>
        <span>
          {depth > 0 && <span className="text-slate-600">↳ </span>}
          {it.count > 1 && <span className="font-mono text-slate-400">{it.count}× </span>}
          {nameOf('item', it.ref)}
          {it.primary && <span className="ml-2 rounded bg-neon/15 px-1 font-mono text-[10px] text-neon">PRIMÄR</span>}
          <Source prefix="item" refId={it.ref} />
        </span>
        <span className="shrink-0 text-xs text-slate-400">{details.join(' · ')}</span>
      </li>
      {it.accessories.map((a, i) => (
        <ItemRow key={i} it={a} depth={depth + 1} />
      ))}
    </>
  )
}

export function CharacterSheet({ c }: { c: Character }) {
  const rewards = totalRewards(c)
  const [state, update] = useCharState(c.name)
  const tradition = c.tradition ?? state.tradition
  const size = monitorSize(c)
  const woundMod = woundModifier(Math.min(state.physical, size.physical), Math.min(state.stun, size.stun))
  const spellGroups = SPELL_ORDER.concat(['']).map((cat) => ({
    cat,
    spells: c.spells
      .filter((s) => {
        const sc = lookup('spell', s.ref)?.a?.cat ?? ''
        return cat ? sc === cat : !SPELL_ORDER.includes(sc)
      })
      .sort((x, y) => nameOf('spell', x.ref).localeCompare(nameOf('spell', y.ref), 'de')),
  })).filter((g) => g.spells.length)
  const hasMagic = attr(c, 'MAGIC') > 0
  const hasResonance = attr(c, 'RESONANCE') > 0
  const knowledge = c.skills.filter((s) => s.ref === 'knowledge' || s.ref === 'language')
  const active = c.skills.filter((s) => s.ref !== 'knowledge' && s.ref !== 'language')
  const sinName = (id?: string) => c.sins.find((s) => s.id === id)?.name

  const look = [
    c.look.age && `${c.look.age} Jahre`,
    c.look.size && `${c.look.size} cm`,
    c.look.weight && `${c.look.weight} kg`,
    c.look.hair && `Haare ${c.look.hair}`,
    c.look.eyes && `Augen ${c.look.eyes}`,
    c.look.skin && `Haut ${c.look.skin}`,
  ].filter(Boolean)

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {/* Kopf */}
      <section className="card flex flex-col gap-4 rounded-lg border border-neon-dim/60 bg-slate-900/80 p-4 sm:flex-row md:col-span-2 xl:col-span-3">
        {c.image && <img src={c.image} alt={c.name} className="h-48 w-48 shrink-0 rounded-md border border-slate-700 object-cover" />}
        <div className="flex-1">
          <h1 className="font-mono text-3xl font-bold text-neon">{c.name}</h1>
          {c.realName && <p className="text-slate-400">{c.realName}</p>}
          <p className="mt-2 text-lg">
            {[c.metatype && nameOf('metatype', c.metatype), c.magicOrResonance && nameOf('mor', c.magicOrResonance), label('gender', c.gender)]
              .filter(Boolean)
              .join(' · ')}
            {c.tradition && <span className="text-slate-400"> · Tradition: {nameOf('tradition', c.tradition)}</span>}
            {!c.tradition && usesSpells(c) && (
              <span className="ml-2 inline-flex items-center gap-2 text-sm text-slate-400">
                Tradition: <TraditionSelect value={state.tradition} onChange={(t) => update({ tradition: t })} />
                {state.tradition && <span className="hidden print:inline">{nameOf('tradition', state.tradition)}</span>}
              </span>
            )}
          </p>
          {look.length > 0 && <p className="mt-1 text-sm text-slate-400">{look.join(' · ')}</p>}
          <div className="mt-4 flex flex-wrap gap-6 font-mono">
            <Stat label="Edge" value={String(attr(c, 'EDGE'))} />
            <Stat label="Karma frei" value={nf.format(c.karmaFree)} />
            <Stat label="Gesamt-Karma" value={nf.format(c.karmaFree + c.karmaInvested)} />
            <Stat label="Ruf" value={String(c.reputation)} />
            {initiateGrade(c) > 0 && <Stat label="Initiatengrad" value={String(initiateGrade(c))} />}
            <Stat label="Nuyen" value={`${nf.format(c.nuyen)} ¥`} />
            {c.charGen && <Stat label="Erschaffung" value={label('charGen', c.charGen)} />}
            <Stat label="Modus" value={c.career ? 'Karriere' : 'Erschaffung'} />
          </div>
        </div>
      </section>

      <ConditionMonitor c={c} state={state} update={update} />

      <div className="flex flex-col gap-4">
        <Card title="Attribute">
          <div className="grid grid-cols-4 gap-2">
            {ATTRIBUTES.filter((a) => (a.id === 'MAGIC' ? hasMagic : a.id === 'RESONANCE' ? hasResonance : true)).map((a) => (
              <div key={a.id} className="rounded border border-slate-800 bg-slate-950/60 p-2 text-center" title={a.name}>
                <div className="font-mono text-[10px] text-slate-500">{a.short}</div>
                <div className="font-mono text-2xl text-slate-100">{attr(c, a.id)}</div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Fertigkeiten">
          <table className="w-full text-sm">
            <thead>
              <tr><Th>Fertigkeit</Th><Th className="text-right">Stufe</Th><Th className="text-right">Attr.</Th><Th className="text-right">Pool</Th></tr>
            </thead>
            <tbody>
              {[...active]
                .sort((x, y) => nameOf('skill', x.ref).localeCompare(nameOf('skill', y.ref), 'de'))
                .map((s, i) => {
                  const a = lookup('skill', s.ref)?.a?.attr
                  const pool = skillPoolWithFocus(c, s.ref)
                  return (
                    <tr key={i} className="border-t border-slate-800/70">
                      <td className="py-1">
                        <Name prefix="skill" r={s} />
                        {s.specs.length > 0 && (
                          <div className="text-xs text-slate-400">
                            Spez.: {s.specs.map((sp) => nameOf(`skill.${s.ref}.skillspec`, sp)).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="text-right font-mono">{s.value}</td>
                      <td className="text-right font-mono text-slate-400">{a ? attrShort(a) : ''}</td>
                      <td className="text-right font-mono text-neon" title={pool?.formula}>{pool ? fmtPool(pool) : ''}</td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
          {knowledge.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">Wissen &amp; Sprachen</h3>
              <ul className="space-y-1 text-sm">
                {knowledge.map((s, i) => (
                  <li key={i} className="flex justify-between">
                    <span>
                      {s.choices.join(', ') || nameOf('skill', s.ref)}
                      <span className="ml-2 text-xs text-slate-500">{nameOf('skill', s.ref)}</span>
                    </span>
                    <span className="font-mono">{s.ref === 'language' && s.choices.some((x) => /mutter|native/i.test(x)) ? 'M' : s.value}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      <QuickRefCard c={c} tradition={tradition} woundMod={woundMod}>
          <ul className="space-y-1 text-sm">
            {derivedValues(c).map((d) => (
              <li key={d.label} className="flex justify-between gap-2" title={d.hint}>
                <span>
                  {d.label}
                  {d.hint && <span className="ml-2 font-mono text-[10px] text-slate-500">{d.hint}</span>}
                </span>
                <span className="font-mono whitespace-nowrap text-slate-100">{d.value}</span>
              </li>
            ))}
          </ul>
      </QuickRefCard>

      <CombatCard c={c} tradition={tradition} />
      <DefenseCard c={c} tradition={tradition} />

      {(hasMagic || c.spells.length > 0) && (
        <Card title="Zauber" className="md:col-span-2">
          {c.spells.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr><Th>Zauber</Th><Th>Typ</Th><Th>RW</Th><Th>Dauer</Th><Th>Schaden</Th><Th className="text-right">Entzug</Th><Th className="text-right">Regelwerk</Th></tr>
                </thead>
                {spellGroups.map((g) => (
                  <tbody key={g.cat}>
                    <tr>
                      <td colSpan={7} className="pt-3 pb-1 font-mono text-[11px] tracking-wider text-accent uppercase">
                        {g.cat ? label('spellCat', g.cat) : 'Sonstige'}
                      </td>
                    </tr>
                    {g.spells.map((s, i) => {
                      const a = lookup('spell', s.ref)?.a ?? {}
                      return (
                        <tr key={i} className="border-t border-slate-800/70">
                          <td className="py-1"><Name prefix="spell" r={s} /></td>
                          <td className="font-mono">{label('spellType', a.type)}</td>
                          <td className="font-mono">{label('spellRange', a.range)}</td>
                          <td className="font-mono">{label('spellDur', a.dur)}</td>
                          <td className="font-mono">{label('dmg', a.dmg)}</td>
                          <td className="text-right font-mono text-neon">{a.drain}</td>
                          <td className="text-right font-mono text-xs text-slate-400" title={bookName('spell', s.ref)}>{sourceOf('spell', s.ref)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                ))}
              </table>
              <p className="mt-2 font-mono text-[10px] text-slate-500">
                Typ: M = Mana, P = physisch · RW: BF = Blickfeld, B = Berührung, S = Selbst, (F) = Flächenwirkung · Dauer: S = sofort, A = aufrechterhalten, P = permanent, L = limitiert · Schaden: K = körperlich, G = geistig
              </p>
            </div>
          ) : (
            <Empty />
          )}
        </Card>
      )}

      {(hasMagic || c.metaEchoes.length > 0 || c.foci.length > 0) && (
        <Card title={hasResonance ? 'Echos' : 'Metamagie & Foki'}>
          <RefList prefix="metaecho" refs={c.metaEchoes} />
          {c.foci.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 font-mono text-[10px] tracking-wider text-slate-500 uppercase">Foki</h3>
              <RefList prefix="focus" refs={c.foci} />
            </>
          )}
        </Card>
      )}

      {c.adeptPowers.length > 0 && (
        <Card title="Adeptenkräfte"><RefList prefix="adeptpower" refs={c.adeptPowers} /></Card>
      )}
      {c.complexForms.length > 0 && (
        <Card title="Komplexe Formen"><RefList prefix="complexform" refs={c.complexForms} /></Card>
      )}
      {c.rituals.length > 0 && <Card title="Rituale"><RefList prefix="ritual" refs={c.rituals} /></Card>}
      {c.martialArts.length > 0 && (
        <Card title="Kampfkünste"><RefList prefix="martialart" refs={c.martialArts} /></Card>
      )}

      <Card title="Ausrüstung" className="md:col-span-2">
        {c.items.length ? (
          <ul className="space-y-1">
            {c.items.map((it, i) => <ItemRow key={i} it={it} />)}
          </ul>
        ) : (
          <Empty />
        )}
      </Card>

      <Card title="Kontakte">
        {c.contacts.length ? (
          <table className="w-full text-sm">
            <thead>
              <tr><Th>Name</Th><Th className="text-right">Einfl.</Th><Th className="text-right">Loy.</Th></tr>
            </thead>
            <tbody>
              {c.contacts.map((k, i) => (
                <tr key={i} className="border-t border-slate-800/70">
                  <td className="py-1">
                    {k.name}
                    <div className="text-xs text-slate-400">
                      {[k.typeName, label('contactType', k.type)].filter(Boolean).join(' · ')}
                    </div>
                  </td>
                  <td className="text-right font-mono">{k.rating}</td>
                  <td className="text-right font-mono">{k.loyalty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty />
        )}
      </Card>

      <Card title="SINs, Lizenzen & Lebensstil">
        <ul className="space-y-1 text-sm">
          {c.sins.map((s, i) => (
            <li key={i} className="flex justify-between"><span>SIN: {s.name}</span><span className="font-mono text-slate-400">{label('sinQuality', s.quality)}</span></li>
          ))}
          {c.licenses.map((l, i) => (
            <li key={`l${i}`} className="flex justify-between">
              <span>Lizenz: {l.name}{l.sin && <span className="text-xs text-slate-500"> ({sinName(l.sin)})</span>}</span>
              <span className="font-mono text-slate-400">{label('sinQuality', l.rating)}</span>
            </li>
          ))}
          {c.lifestyles.map((l, i) => (
            <li key={`s${i}`} className="flex justify-between">
              <span>Lebensstil: {l.name ?? nameOf('lifestyle', l.ref)}{l.sin && <span className="text-xs text-slate-500"> ({sinName(l.sin)})</span>}</span>
              <span className="font-mono text-slate-400">{l.months} Mon.</span>
            </li>
          ))}
        </ul>
        {!c.sins.length && !c.licenses.length && !c.lifestyles.length && <Empty />}
      </Card>

      {c.rewards.length > 0 && (
        <Card title="Runs & Belohnungen" className="md:col-span-2">
          <table className="w-full text-sm">
            <thead>
              <tr><Th>Datum</Th><Th>Run</Th><Th>SL</Th><Th className="text-right">Karma</Th><Th className="text-right">Nuyen</Th></tr>
            </thead>
            <tbody>
              {c.rewards.map((r, i) => (
                <tr key={i} className="border-t border-slate-800/70">
                  <td className="py-1 font-mono text-slate-400">{fmtDate(r.date)}</td>
                  <td>{r.title}</td>
                  <td className="text-slate-400">{r.gamemaster}</td>
                  <td className="text-right font-mono">{r.karma}</td>
                  <td className="text-right font-mono">{nf.format(r.nuyen)} ¥</td>
                </tr>
              ))}
              <tr className="border-t border-slate-600 font-semibold">
                <td colSpan={3} className="py-1">Summe</td>
                <td className="text-right font-mono text-neon">{rewards.karma}</td>
                <td className="text-right font-mono text-neon">{nf.format(rewards.nuyen)} ¥</td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}

      {c.history.length > 0 && (
        <Card title="Karma-Ausgaben">
          <ul className="space-y-1 text-sm">
            {c.history.map((h, i) => {
              const prefix = h.type ? HISTORY_PREFIX[h.type] : undefined
              return (
                <li key={i} className="flex justify-between gap-2">
                  <span>
                    <span className="font-mono text-xs text-slate-500">{fmtDate(h.date)}</span>{' '}
                    {prefix ? nameOf(prefix, h.ref) : h.ref}
                    <span className="text-xs text-slate-500"> · {label('historyType', h.type)}</span>
                  </span>
                  <span className="font-mono">{h.karma}</span>
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      {c.extras.map((x) => (
        <Card key={x.tag} title={`Weitere Daten: ${x.tag}`}>
          <ul className="space-y-1 text-sm">
            {x.refs.map((r, i) => (
              <li key={i}>{r.ref}{r.value !== undefined && ` (${r.value})`}{r.choices.length > 0 && ` – ${r.choices.join(', ')}`}</li>
            ))}
          </ul>
        </Card>
      ))}

      <Card title="Gaben & Handicaps" className="md:col-span-2 xl:col-span-3">
        {c.qualities.length ? (
          <ul className="space-y-1 text-sm">
            {c.qualities.map((q, i) => {
              const e = lookup('quality', q.ref)
              const negative = e?.a?.pos === 'false'
              return (
                <li key={i} className="flex items-baseline justify-between gap-2">
                  <span className={negative ? 'text-accent' : ''}>
                    <Name prefix="quality" r={q} />
                    {q.value !== undefined && <span className="font-mono text-slate-400"> {q.value}</span>}
                    <Source prefix="quality" refId={q.ref} />
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">{negative ? 'Handicap' : 'Gabe'}</span>
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty />
        )}
      </Card>

      {c.notes && (
        <Card title="Notizen" className="md:col-span-2 xl:col-span-3">
          <p className="text-sm whitespace-pre-wrap">{c.notes}</p>
        </Card>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[10px] tracking-wider text-slate-500 uppercase">{label}</div>
      <div className="text-lg text-slate-100">{value}</div>
    </div>
  )
}
