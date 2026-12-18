import { useCallback, useEffect, useState } from 'react'
import { CharacterSheet } from './components/CharacterSheet'
import { parseCharacter, type Character } from './lib/character'
import { CODE_RE, loadCharacter, saveCharacter, shareUrl } from './lib/cloud'
import { patchCharState, readCharState } from './lib/useCharState'

interface Loaded {
  file: string
  xml: string
  character: Character
  /** Code der Ablage auf dem Server, falls gespeichert/geladen */
  code?: string
}

const STORAGE_KEY = 'commlink-online.characters'

function loadStored(): Loaded[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    return (JSON.parse(raw) as { file: string; xml: string; code?: string }[]).flatMap((s) => {
      try {
        return [{ ...s, character: parseCharacter(s.xml) }]
      } catch {
        return []
      }
    })
  } catch {
    return []
  }
}

export default function App() {
  const [chars, setChars] = useState<Loaded[]>(loadStored)
  const [active, setActive] = useState(0)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [dragging, setDragging] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<{ code: string; name: string; replaced?: boolean }>()
  const [copied, setCopied] = useState(false)

  /** Charakter hinzufügen bzw. gleichnamigen ersetzen und anzeigen */
  const upsert = useCallback((added: Loaded[]) => {
    setChars((prev) => {
      const next = prev.filter((p) => !added.some((a) => a.character.name === p.character.name))
      const merged = [...next, ...added]
      setActive(merged.findIndex((m) => m === added[0]))
      return merged
    })
  }, [])

  // Aufruf über commlink.olekrieger.de/CODE: Charakter vom Server laden
  useEffect(() => {
    const m = location.pathname.match(CODE_RE)
    if (!m) return
    const code = m[1].toUpperCase()
    setNotice(`Lade Charakter ${code} …`)
    loadCharacter(code)
      .then((r) => {
        const character = parseCharacter(r.xml)
        if (r.tradition && !readCharState(character.name).tradition) patchCharState(character.name, { tradition: r.tradition })
        upsert([{ file: `${code}.xml`, xml: r.xml, character, code }])
        setNotice(undefined)
      })
      .catch((e) => {
        setNotice(undefined)
        setError(`Code ${code}: ${e instanceof Error ? e.message : String(e)}`)
      })
  }, [upsert])

  // Im Browser merken, damit die Charaktere nach dem Neuladen noch da sind
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(chars.map(({ file, xml, code }) => ({ file, xml, code }))))
      setNotice(undefined)
    } catch {
      setNotice('Der Browser-Speicher ist voll – die Charaktere sind nach dem Neuladen nicht mehr da.')
    }
  }, [chars])

  const addFiles = useCallback(async (files: FileList | File[]) => {
    setError(undefined)
    const added: Loaded[] = []
    const errors: string[] = []
    for (const f of Array.from(files)) {
      try {
        const xml = await f.text()
        added.push({ file: f.name, xml, character: parseCharacter(xml) })
      } catch (e) {
        errors.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`)
      }
    }
    if (errors.length) setError(errors.join('\n'))
    if (added.length) upsert(added)
  }, [upsert])

  const remove = (i: number) => {
    setChars((prev) => prev.filter((_, j) => j !== i))
    setActive((a) => Math.max(0, a > i ? a - 1 : a === i ? a - 1 : a))
  }

  const current = chars[active]

  // URL zeigt den Code des aktiven Charakters (zum Teilen/Lesezeichen)
  useEffect(() => {
    const path = current?.code ? `/${current.code}` : '/'
    if (location.pathname !== path) history.replaceState(null, '', path)
  }, [current?.code])

  const save = async () => {
    if (!current) return
    setSaving(true)
    setError(undefined)
    try {
      const tradition = current.character.tradition ?? readCharState(current.character.name).tradition
      const r = await saveCharacter(current.xml, tradition, current.code)
      setChars((prev) => prev.map((p) => (p === current ? { ...p, code: r.code } : p)))
      setSaved({ code: r.code, name: r.name, replaced: r.replaced })
      setCopied(false)
    } catch (e) {
      setError(`Speichern fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="min-h-screen"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files)
      }}
    >
      <header className="no-print border-b border-slate-800 bg-slate-950/80">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <span className="font-mono text-sm font-bold tracking-[0.3em] text-neon">COMMLINK//ONLINE</span>
          <nav className="flex flex-1 flex-wrap gap-1">
            {chars.map((c, i) => (
              <span
                key={c.character.name + i}
                className={`flex items-center rounded border text-sm ${i === active ? 'border-neon bg-neon/10 text-neon' : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}
              >
                <button className="px-2 py-1" onClick={() => setActive(i)}>{c.character.name}</button>
                <button className="px-1.5 py-1 text-slate-500 hover:text-accent" title="Entfernen" onClick={() => remove(i)}>×</button>
              </span>
            ))}
          </nav>
          <label className="cursor-pointer rounded border border-slate-700 px-3 py-1 text-sm hover:border-neon hover:text-neon">
            Charakter laden…
            <input type="file" accept=".xml" multiple className="hidden" onChange={(e) => e.target.files && addFiles(e.target.files)} />
          </label>
          {current && (
            <button
              className="rounded border border-neon/60 bg-neon/10 px-3 py-1 text-sm text-neon hover:bg-neon/20 disabled:opacity-50"
              onClick={save}
              disabled={saving}
              title={current.code ? `Gespeichert unter ${current.code} – erneut speichern überschreibt diesen Code` : 'Auf dem Server ablegen und Code erhalten'}
            >
              {saving ? 'Speichere…' : current.code ? `Speichern (${current.code})` : 'Speichern'}
            </button>
          )}
          {current && (
            <button className="rounded border border-slate-700 px-3 py-1 text-sm hover:border-neon hover:text-neon" onClick={() => window.print()}>
              Drucken
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl p-4">
        {error && <pre className="no-print mb-4 rounded border border-accent/50 bg-accent/10 p-3 text-sm whitespace-pre-wrap text-accent">{error}</pre>}
        {notice && <p className="no-print mb-4 rounded border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300">{notice}</p>}
        {current ? (
          <CharacterSheet c={current.character} />
        ) : (
          <div className="mt-16 rounded-xl border-2 border-dashed border-slate-700 p-12 text-center">
            <p className="font-mono text-lg text-neon">Charakterdatei hierher ziehen</p>
            <p className="mt-2 text-slate-400">
              oder oben auf „Charakter laden…“ klicken. Erwartet wird die <code>.xml</code>-Datei aus Commlink 6.
            </p>
            <p className="mt-6 text-sm text-slate-500">
              Unter Windows liegt sie in{' '}
              <code className="text-slate-300">%USERPROFILE%\CommLink6\player\myself\shadowrun6\&lt;ID&gt;\&lt;Name&gt;.xml</code>.
              Die Datei bleibt in deinem Browser – erst „Speichern“ legt sie auf dem Server ab und gibt dir einen Code
              (abrufbar unter <code className="text-slate-300">{location.host}/CODE</code>).
            </p>
          </div>
        )}
      </main>

      {saved && (
        <div className="no-print fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-4" onClick={() => setSaved(undefined)}>
          <div className="w-full max-w-md rounded-xl border border-neon/50 bg-slate-900 p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <p className="font-mono text-xs tracking-[0.2em] text-neon uppercase">Gespeichert</p>
            <p className="mt-2">{saved.name} ist abrufbar unter dem Code</p>
            <p className="my-3 text-center font-mono text-4xl tracking-[0.25em] text-neon">{saved.code}</p>
            <div className="flex gap-2">
              <input readOnly value={shareUrl(saved.code)} className="flex-1 rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-sm" onFocus={(e) => e.target.select()} />
              <button
                className="rounded border border-neon/60 bg-neon/10 px-3 py-1 text-sm text-neon hover:bg-neon/20"
                onClick={() => navigator.clipboard?.writeText(shareUrl(saved.code)).then(() => setCopied(true))}
              >
                {copied ? 'Kopiert ✓' : 'Link kopieren'}
              </button>
            </div>
            {saved.replaced && (
              <p className="mt-3 text-sm text-amber-300">
                Unter dem bisherigen Code war ein anderer Charakter gespeichert – deshalb gibt es einen neuen Code.
              </p>
            )}
            <p className="mt-3 text-xs text-slate-400">
              Wer den Link hat, kann den Charakter ansehen und erneut speichern – der Code bleibt gleich. Der Server hebt die letzten 10 Versionen auf.
            </p>
            <button className="mt-4 w-full rounded border border-slate-700 py-1 text-sm hover:border-neon hover:text-neon" onClick={() => setSaved(undefined)}>
              Schließen
            </button>
          </div>
        </div>
      )}

      {dragging && (
        <div className="no-print pointer-events-none fixed inset-0 flex items-center justify-center bg-slate-950/80">
          <p className="rounded-xl border-2 border-dashed border-neon px-10 py-8 font-mono text-xl text-neon">Loslassen zum Laden</p>
        </div>
      )}
    </div>
  )
}
