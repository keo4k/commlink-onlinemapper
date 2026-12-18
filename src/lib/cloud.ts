// Ablage auf dem Webspace: Charakter speichern -> 8-stelliger Code, Abruf über /CODE
export interface SaveResult { code: string; key: string; name: string }
export interface LoadResult { code: string; name: string; tradition: string | null; updated: string | null; xml: string }

const KEYS = 'commlink-online.keys'

/** Bearbeitungsschlüssel je Code (nur in dem Browser, der gespeichert hat) */
export function keyFor(code: string): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem(KEYS) ?? '{}') as Record<string, string>)[code]
  } catch {
    return undefined
  }
}
function rememberKey(code: string, key: string) {
  try {
    const all = JSON.parse(localStorage.getItem(KEYS) ?? '{}') as Record<string, string>
    all[code] = key
    localStorage.setItem(KEYS, JSON.stringify(all))
  } catch {
    /* ohne Schlüssel kann später nur ein neuer Code angelegt werden */
  }
}

export class CloudError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new CloudError('Server nicht erreichbar – bist du online?', 0)
  }
  const data = await res.json().catch(() => ({ error: `Unerwartete Antwort vom Server (${res.status}).` }))
  if (!res.ok) throw new CloudError(data.error ?? `Fehler ${res.status}`, res.status)
  return data as T
}

export async function saveCharacter(xml: string, tradition: string | undefined, code?: string): Promise<SaveResult & { replaced?: boolean }> {
  const key = code ? keyFor(code) : undefined
  const send = (body: object) =>
    call<SaveResult>('/api/save.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  let result: SaveResult & { replaced?: boolean }
  if (code && key) {
    try {
      result = await send({ xml, tradition, code, key })
    } catch (e) {
      // Code gehört einem anderen Browser oder existiert nicht mehr -> neuen Code anlegen
      if (e instanceof CloudError && (e.status === 403 || e.status === 404)) {
        result = { ...(await send({ xml, tradition })), replaced: true }
      } else throw e
    }
  } else {
    result = { ...(await send({ xml, tradition })), replaced: Boolean(code) }
  }
  rememberKey(result.code, result.key)
  return result
}

export function loadCharacter(code: string): Promise<LoadResult> {
  return call<LoadResult>(`/api/load.php?code=${encodeURIComponent(code)}`)
}

export const CODE_RE = /^\/([A-Za-z0-9]{8})\/?$/
export const shareUrl = (code: string) => `${location.origin}/${code}`
