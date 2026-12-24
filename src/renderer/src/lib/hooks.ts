import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Command, CommandError } from '../../../shared/commands'
import { run, useAppState } from './state'

/** The time, refreshed every `everyMs`. */
export function useNow(everyMs = 1000): number {
  const { clockOffsetMs } = useAppState()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now())
    }, everyMs)
    return () => {
      clearInterval(timer)
    }
  }, [everyMs])
  return now + clockOffsetMs
}

const escapes: (() => void)[] = []

/** What Esc does while this is on screen. The last one shown answers first. */
export function useEscape(action: () => void, active = true): void {
  const latest = useRef(action)
  useEffect(() => {
    latest.current = action
  })
  useEffect(() => {
    if (!active) return
    const entry = (): void => {
      latest.current()
    }
    escapes.push(entry)
    return () => {
      escapes.splice(escapes.indexOf(entry), 1)
    }
  }, [active])
}

export function pressEscape(): void {
  escapes.at(-1)?.()
}

export interface Action {
  busy: boolean
  error: CommandError | null
  /** Runs a command. Gives its result only when it worked. */
  perform: (command: Command) => Promise<{ id?: string } | null>
  reset: () => void
}

export function useAction(): Action {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<CommandError | null>(null)
  const perform = useCallback(async (command: Command) => {
    setBusy(true)
    setError(null)
    try {
      const result = await run(command)
      if (result.ok) return result
      setError(result.error)
      return null
    } catch {
      setError('unexpected')
      return null
    } finally {
      setBusy(false)
    }
  }, [])
  const reset = useCallback(() => {
    setError(null)
  }, [])
  return { busy, error, perform, reset }
}

/** Whether the window matches a condition, for what a style alone cannot do. */
export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = matchMedia(query)
      media.addEventListener('change', listener)
      return () => {
        media.removeEventListener('change', listener)
      }
    },
    [query]
  )
  return useSyncExternalStore(subscribe, () => matchMedia(query).matches)
}
