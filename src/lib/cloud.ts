// Ablage auf dem Webspace: Charakter speichern -> 8-stelliger Code, Abruf über /CODE.
// Wer den Code kennt, kann denselben Charakter überschreiben (Server hebt 10 Versionen auf).
export interface SaveResult { code: string; name: string }
export interface LoadResult { code: string; name: string; tradition: string | null; updated: string | null; xml: string }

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

/** Speichert unter dem bisherigen Code; enthält der einen anderen Charakter (oder existiert nicht mehr), gibt es einen neuen */
export async function saveCharacter(xml: string, tradition: string | undefined, code?: string): Promise<SaveResult & { replaced?: boolean }> {
  const send = (body: object) =>
    call<SaveResult>('/api/save.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  if (!code) return send({ xml, tradition })
  try {
    return await send({ xml, tradition, code })
  } catch (e) {
    if (e instanceof CloudError && (e.status === 409 || e.status === 404)) {
      return { ...(await send({ xml, tradition })), replaced: true }
    }
    throw e
  }
}

export function loadCharacter(code: string): Promise<LoadResult> {
  return call<LoadResult>(`/api/load.php?code=${encodeURIComponent(code)}`)
}

export const CODE_RE = /^\/([A-Za-z0-9]{8})\/?$/
export const shareUrl = (code: string) => `${location.origin}/${code}`
