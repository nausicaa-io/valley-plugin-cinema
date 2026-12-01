import type { ValleyPluginApi } from '@valley/plugin-sdk'
import type { FileBaseline } from '@valley/plugin-sdk/types'
import { STATE_FILE, defaultState, mergeState, normalizeState, type CinemaState } from '../model/state'

export const SAVE_DELAY_MS = 400
const MAX_ATTEMPTS = 4

export interface Persistence {
  getState(): CinemaState
  subscribe(listener: () => void): () => void
  /** `matchKeys` names the matches the change touched, so a merge keeps exactly those. */
  update(change: (state: CinemaState) => CinemaState, touched: { list?: boolean; matchKeys?: readonly string[]; files?: readonly string[] }): void
  flush(): Promise<void>
  dispose(): Promise<void>
}

/**
 * `cinema.json` in the plugin data folder. Changes apply at once and are
 * written after a short pause, guarded by the file's baseline; when another
 * window saved in between, its document is read again and this window's own
 * changes are laid over it before retrying.
 */
export function createPersistence(api: Pick<ValleyPluginApi, 'data'>, delay = SAVE_DELAY_MS): Persistence {
  let state = defaultState()
  let baseline: FileBaseline | null = null
  let listDirty = false
  const matchesDirty = new Set<string>()
  const filesDirty = new Set<string>()
  let timer: ReturnType<typeof setTimeout> | null = null
  let writing: Promise<void> | null = null
  let disposed = false
  let loaded = false
  const early: Array<() => void> = []
  const listeners = new Set<() => void>()
  const emit = (): void => { for (const listener of [...listeners]) listener() }
  const dirty = (): boolean => listDirty || matchesDirty.size > 0 || filesDirty.size > 0

  const adopt = (raw: string | null, nextBaseline: FileBaseline | null): void => {
    let parsed: unknown = null
    if (raw) {
      try { parsed = JSON.parse(raw) } catch { parsed = null }
    }
    const remote = normalizeState(parsed)
    state = dirty() ? mergeState(remote, state, listDirty, matchesDirty, filesDirty) : remote
    baseline = nextBaseline
    emit()
  }

  const write = async (): Promise<void> => {
    for (let attempt = 0; attempt < MAX_ATTEMPTS && dirty(); attempt++) {
      const savedList = listDirty
      const savedMatches = new Set(matchesDirty)
      const savedFiles = new Set(filesDirty)
      const content = `${JSON.stringify(state, null, 2)}\n`
      const result = await api.data.files.writeTextGuarded(STATE_FILE, content, baseline)
      if (result.ok) {
        baseline = result.baseline
        if (savedList) listDirty = false
        for (const key of savedMatches) matchesDirty.delete(key)
        for (const path of savedFiles) filesDirty.delete(path)
        return
      }
      const fresh = await api.data.files.readTextBaseline(STATE_FILE)
      adopt(fresh?.content ?? null, fresh?.baseline ?? null)
    }
  }

  const schedule = (): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { timer = null; void persistence.flush() }, delay)
  }

  void (async () => {
    try {
      const read = await api.data.files.readTextBaseline(STATE_FILE)
      if (!disposed) adopt(read?.content ?? null, read?.baseline ?? null)
    } catch {
      // An unreadable document keeps the defaults; a guarded save never replaces a file it could not read.
    }
    loaded = true
    for (const change of early.splice(0)) change()
  })()

  const persistence: Persistence = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    update(change, touched) {
      const apply = (): void => {
        state = change(state)
        if (touched.list) listDirty = true
        for (const key of touched.matchKeys ?? []) matchesDirty.add(key)
        for (const path of touched.files ?? []) filesDirty.add(path)
        emit()
        schedule()
      }
      if (loaded) apply()
      else {
        early.push(apply)
        // Shown at once; the saved document is laid underneath when it arrives.
        state = change(state)
        emit()
      }
    },
    async flush() {
      if (timer) { clearTimeout(timer); timer = null }
      if (!loaded || !dirty()) return writing ?? undefined
      const run = (writing ?? Promise.resolve()).then(write).catch(() => {}).finally(() => { if (writing === run) writing = null })
      writing = run
      return run
    },
    async dispose() {
      await persistence.flush()
      disposed = true
      listeners.clear()
    }
  }
  return persistence
}
