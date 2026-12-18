import { useCallback, useEffect, useState } from 'react'

/** Pro Charakter im Browser gespeicherte Spielstände (nicht Teil der Commlink-Datei) */
export interface CharState {
  /** gewählte Tradition, falls die Datei keine enthält */
  tradition?: string
  physical: number
  stun: number
  overflow: number
}

const EMPTY: CharState = { physical: 0, stun: 0, overflow: 0 }
const key = (name: string) => `commlink-online.state.${name}`

export function readCharState(name: string): CharState {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(key(name)) ?? '{}') }
  } catch {
    return EMPTY
  }
}

export function useCharState(name: string) {
  const [state, setState] = useState<CharState>(() => readCharState(name))
  useEffect(() => setState(readCharState(name)), [name])
  const update = useCallback(
    (patch: Partial<CharState>) =>
      setState((prev) => {
        const next = { ...prev, ...patch }
        try {
          localStorage.setItem(key(name), JSON.stringify(next))
        } catch {
          /* Speicher voll – Zustand gilt dann nur bis zum Neuladen */
        }
        return next
      }),
    [name],
  )
  return [state, update] as const
}

/** Einzelne Werte setzen, ohne Hook (z. B. Tradition aus einem gespeicherten Code) */
export function patchCharState(name: string, patch: Partial<CharState>) {
  try {
    localStorage.setItem(key(name), JSON.stringify({ ...readCharState(name), ...patch }))
  } catch {
    /* ignorieren */
  }
}
