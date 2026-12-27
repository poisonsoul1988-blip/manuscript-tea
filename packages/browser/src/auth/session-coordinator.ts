import type { AuthAudience } from '@manuscript/contracts'

export type BrowserSessionState = 'authenticated' | 'cleared'

export type BrowserSessionEvent = {
  epoch: string
  state: BrowserSessionState
}

const sessionEventStorageKey = (audience: AuthAudience) => 'manuscript_tea:' + audience + ':auth-session-event'
const currentSessionEvents: Record<AuthAudience, BrowserSessionEvent> = {
  client: { epoch: 'initial', state: 'cleared' },
  admin: { epoch: 'initial', state: 'cleared' },
}

export function currentBrowserSessionEpoch(audience: AuthAudience = 'client') {
  const storedEvent = readStoredSessionEvent(audience)
  if (storedEvent) currentSessionEvents[audience] = storedEvent
  return currentSessionEvents[audience].epoch
}

export function isBrowserSessionEpochCurrent(epoch: string, audience: AuthAudience = 'client') {
  return currentBrowserSessionEpoch(audience) === epoch
}

export function publishBrowserSessionState(state: BrowserSessionState, audience: AuthAudience = 'client'): BrowserSessionEvent {
  const event = {
    epoch: createEpoch(),
    state,
  } satisfies BrowserSessionEvent
  currentSessionEvents[audience] = event

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(sessionEventStorageKey(audience), JSON.stringify(event))
    } catch {
      // Restricted browser contexts can block storage; the local epoch still protects this tab.
    }
  }

  return event
}

export function subscribeToBrowserSessionChanges(
  listener: (event: BrowserSessionEvent) => void,
  audience: AuthAudience = 'client',
) {
  if (typeof window === 'undefined') return () => undefined

  const handleStorage = (storageEvent: StorageEvent) => {
    if (storageEvent.key !== sessionEventStorageKey(audience)) return

    const sessionEvent = parseSessionEvent(storageEvent.newValue)
    if (!sessionEvent) return

    currentSessionEvents[audience] = sessionEvent
    listener(sessionEvent)
  }

  window.addEventListener('storage', handleStorage)
  return () => window.removeEventListener('storage', handleStorage)
}

function readStoredSessionEvent(audience: AuthAudience) {
  if (typeof localStorage === 'undefined') return null

  try {
    return parseSessionEvent(localStorage.getItem(sessionEventStorageKey(audience)))
  } catch {
    return null
  }
}

function parseSessionEvent(value: string | null): BrowserSessionEvent | null {
  if (!value) return null

  try {
    const parsed = JSON.parse(value) as Partial<BrowserSessionEvent>
    if (
      typeof parsed.epoch !== 'string' ||
      (parsed.state !== 'authenticated' && parsed.state !== 'cleared')
    ) {
      return null
    }
    return { epoch: parsed.epoch, state: parsed.state }
  } catch {
    return null
  }
}

function createEpoch() {
  return globalThis.crypto?.randomUUID?.()
    ?? `${Date.now()}:${Math.random().toString(36).slice(2)}`
}
