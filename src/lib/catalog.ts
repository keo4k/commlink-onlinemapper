import data from '../data/catalog.json'

export interface CatalogEntry {
  de?: string
  en?: string
  /** Seite in der deutschen Ausgabe */
  p?: number
  /** Seite in der englischen Ausgabe */
  pe?: number
  /** Quellenbuch (Ordnername im Commlink-Repo) */
  b?: string
  /** Werte aus den Datendateien */
  a?: Record<string, string>
}

export interface Book {
  de?: string
  en?: string
  deShort?: string
  enShort?: string
}

const catalog = data as { books: Record<string, Book>; entries: Record<string, CatalogEntry> }

export function lookup(prefix: string, ref: string): CatalogEntry | undefined {
  return catalog.entries[`${prefix}.${ref}`]
}

/** Anzeigename; fällt auf Englisch bzw. eine lesbare Form der ID zurück */
export function nameOf(prefix: string, ref: string): string {
  const e = lookup(prefix, ref)
  return e?.de ?? e?.en ?? prettify(ref)
}

/** Quellenangabe wie "GRW S. 138" */
export function sourceOf(prefix: string, ref: string): string | undefined {
  const e = lookup(prefix, ref)
  if (!e?.b) return undefined
  const book = catalog.books[e.b]
  const short = book?.deShort ?? book?.enShort ?? e.b
  const page = e.p ?? e.pe
  return page ? `${short} S. ${page}` : short
}

export function bookName(prefix: string, ref: string): string | undefined {
  const e = lookup(prefix, ref)
  if (!e?.b) return undefined
  const book = catalog.books[e.b]
  return book?.de ?? book?.en ?? e.b
}

export function prettify(id: string): string {
  const s = id.replace(/[_-]+/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Alle Einträge eines Typs, z. B. alle Traditionen */
export function listByPrefix(prefix: string): { ref: string; entry: CatalogEntry }[] {
  const p = prefix + '.'
  return Object.entries(catalog.entries)
    .filter(([k]) => k.startsWith(p) && !k.slice(p.length).includes('.'))
    .map(([k, entry]) => ({ ref: k.slice(p.length), entry }))
}
