import type { ValleyPluginApi } from '@valley/plugin-sdk'
import { tmdbLanguage } from '../model/tmdb'

export type TmdbQuery = Record<string, string | number | boolean | undefined>

export interface TmdbClient {
  get(path: string, query?: TmdbQuery): Promise<unknown>
  clear(): void
}

const MEMORY_MAX = 300

/** TMDB reads through the backend, in the interface language, with equal requests shared while the session lasts. */
export function createTmdbClient(api: Pick<ValleyPluginApi, 'backend' | 'ui'>): TmdbClient {
  const memory = new Map<string, Promise<unknown>>()
  return {
    get(path, query = {}) {
      const full: TmdbQuery = { language: tmdbLanguage(api.ui.language()), ...query }
      const key = `${path}?${JSON.stringify(Object.entries(full).sort(([a], [b]) => a.localeCompare(b)))}`
      let pending = memory.get(key)
      if (!pending) {
        pending = api.backend.call('tmdb.get', { path, query: full })
        pending.catch(() => { if (memory.get(key) === pending) memory.delete(key) })
        memory.set(key, pending)
        if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value!)
      }
      return pending
    },
    clear() { memory.clear() }
  }
}
