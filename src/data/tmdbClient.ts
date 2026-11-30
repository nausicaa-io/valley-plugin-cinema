import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { tmdbLanguage } from '../model/tmdb'

export type TmdbQuery = Record<string, string | number | boolean | undefined>

export interface TmdbClient {
  get(path: string, query?: TmdbQuery): Promise<unknown>
  /** The answer when it has already arrived, so a view can draw it in its first frame; else undefined. */
  peek(path: string, query?: TmdbQuery): unknown
  clear(): void
  /** How many answers are kept and roughly how many bytes of TMDB text they came from. */
  readonly stats: { entries: number; bytes: number }
}

export const MEMORY_MAX_ENTRIES = 400
export const MEMORY_MAX_BYTES = 24 * 1024 * 1024
const HIGH_BYTE = /[\x80-\xff]/

/**
 * A TMDB answer from the backend: the body as a binary string (one character
 * per byte, 30 Nov), read here as UTF-8 and parsed; an answer cached before
 * that is already an object and is used as it is.
 */
export function parseBody(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw
  if (!HIGH_BYTE.test(raw)) return JSON.parse(raw)
  const bytes = new Uint8Array(raw.length)
  for (let index = 0; index < raw.length; index++) bytes[index] = raw.charCodeAt(index)
  return JSON.parse(new TextDecoder().decode(bytes))
}

interface Entry {
  pending: Promise<unknown>
  value?: unknown
  done: boolean
  bytes: number
}

/**
 * TMDB reads through the backend, in the interface language. Equal requests
 * share one answer while the session lasts; the oldest answers are let go past
 * 400 entries or about 24 MB of TMDB text.
 */
export function createTmdbClient(api: Pick<ValleyPluginApi, 'backend' | 'ui'>): TmdbClient {
  const memory = new Map<string, Entry>()
  let bytes = 0
  const full = (query: TmdbQuery): TmdbQuery => ({ language: tmdbLanguage(api.ui.language()), ...query })
  const keyOf = (path: string, query: TmdbQuery): string => `${path}?${JSON.stringify(Object.entries(query).filter(([, value]) => value !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))}`
  const remove = (key: string, entry: Entry): void => {
    if (memory.get(key) !== entry) return
    memory.delete(key)
    bytes -= entry.bytes
  }
  const trim = (): void => {
    for (const [key, entry] of memory) {
      if (memory.size <= MEMORY_MAX_ENTRIES && bytes <= MEMORY_MAX_BYTES) break
      if (entry.done) remove(key, entry)
    }
  }
  return {
    get(path, query = {}) {
      const sent = full(query)
      const key = keyOf(path, sent)
      const known = memory.get(key)
      if (known) {
        // Recently used answers stay longest.
        memory.delete(key)
        memory.set(key, known)
        return known.pending
      }
      const entry: Entry = { pending: Promise.resolve(), done: false, bytes: 0 }
      entry.pending = api.backend.call('tmdb.get', { path, query: sent }).then((raw) => {
        let value: unknown
        try { value = parseBody(raw) } catch {
          void api.backend.call('tmdb.drop', { path, query: sent }).catch(() => {})
          throw Object.assign(new Error('TMDB sent an unreadable answer'), { code: 'TMDB_ERROR' })
        }
        entry.value = value
        entry.done = true
        if (memory.get(key) === entry) {
          entry.bytes = typeof raw === 'string' ? raw.length : 0
          bytes += entry.bytes
          trim()
        }
        return value
      })
      entry.pending.catch(() => remove(key, entry))
      memory.set(key, entry)
      trim()
      return entry.pending
    },
    peek(path, query = {}) {
      const entry = memory.get(keyOf(path, full(query)))
      return entry?.done ? entry.value : undefined
    },
    clear() { memory.clear(); bytes = 0 },
    get stats() { return { entries: memory.size, bytes } }
  }
}
