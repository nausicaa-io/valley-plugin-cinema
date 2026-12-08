import { createIndexObserver, type ValleyPluginApi } from '@valley/plugin-sdk'
import { EMPTY_LIBRARY, assignFiles, createLibraryBuilder, normalizeFolder, type Library, type LocalItem } from '../model/library'
import { normalizeKey } from '../model/filename'
import { bestMatch, toPage, type Media, type EpisodeDetail, type PersonDetail, type TitleCard, type TitleDetail } from '../model/tmdb'
import { movieKey, titleKey, toSaved, toggleListed, withFileInfo, type CinemaState, type FileInfo, type Match, type SavedTitle } from '../model/state'
import { normalizeSettings, type CinemaSettings } from '../model/settings'
import { createPersistence, type Persistence } from './persistence'
import { createTmdbClient, type TmdbClient } from './tmdbClient'
import { MAIN_INSTANCE, Navigator, TAB_ROUTES_MAX, normalizeTabRoutes, sameRoute, type Route } from './navigation'

export type CredentialState = 'checking' | 'absent' | 'ok' | 'unreadable'
export type IndexStatus = 'loading' | 'ready' | 'error'

const MATCH_PARALLEL = 3
/** Automatic matches found within this pause are saved together (1 Dec): one write per answer copied every match, quadratic in the library size. */
const MATCH_BATCH_MS = 50
const ROUTES_SAVE_DELAY_MS = 600

/**
 * Everything one Cinema session knows: settings, the TMDB credential state,
 * the library folder from one scoped index observation, the saved watchlist
 * and matches, and the per-tab page history. Every mounted view shares it.
 */
export class CinemaStore {
  readonly persistence: Persistence
  readonly tmdb: TmdbClient
  readonly navigation: Navigator
  settings: CinemaSettings
  credential: CredentialState = 'checking'
  library: Library = EMPTY_LIBRARY
  /** The folder as scanned, before files added with + join their films. */
  private scanned: Library = EMPTY_LIBRARY
  private assignedFrom: CinemaState['files'] | null = null
  indexStatus: IndexStatus = 'loading'
  version = 0
  private observer: ReturnType<typeof createIndexObserver> | null = null
  private observedRoot: string | null = null
  private offObserver: (() => void) | null = null
  private listeners = new Set<() => void>()
  private offs: Array<() => void> = []
  private matching = new Set<string>()
  private matchQueue: LocalItem[] = []
  private matchActive = 0
  private matchResults = new Map<string, Match | null>()
  private matchTimer: ReturnType<typeof setTimeout> | null = null
  private disposed = false
  private routesTimer: ReturnType<typeof setTimeout> | null = null
  /** Own match writes need no new library scan (30 Nov): with thousands of titles that scan ran once per answer. */
  private ownWrite = false
  private buildLibrary = createLibraryBuilder()
  private localIndex: { library: Library; matches: CinemaState['matches']; byTitle: Map<string, LocalItem> } | null = null
  private listedIndex: { list: CinemaState['myList']; keys: Set<string> } | null = null
  /** The last loaded title and person pages by `movie:1`/`tv:1`/`person:1`, for the footer, which reads synchronously. */
  readonly loaded = new Map<string, TitleDetail | PersonDetail | EpisodeDetail>()
  /** Each tab's header title, for the host's surface snapshot (bookmarks, ⋯ menu). */
  readonly tabTitles = new Map<string, string>()
  /** The trailer playing over a Cinema tab's page, if any. */
  trailer: { key: string; title: string; instanceId: string } | null = null

  constructor(readonly api: ValleyPluginApi) {
    this.persistence = createPersistence(api)
    this.tmdb = createTmdbClient(api)
    this.navigation = new Navigator(normalizeTabRoutes((api.settings.get() as Record<string, unknown>).tabRoutes))
    this.settings = normalizeSettings(api.settings.get())
    this.offs.push(
      this.persistence.subscribe(() => {
        if (this.state.files !== this.assignedFrom) this.relink()
        this.bump()
        if (!this.ownWrite) this.queueMatches()
      }),
      this.navigation.subscribe(() => { this.bump(); this.scheduleRoutesSave() }),
      api.settings.subscribe(() => {
        const previous = this.settings
        this.settings = normalizeSettings(api.settings.get())
        if (previous.libraryPath !== this.settings.libraryPath) this.observe()
        if (previous.region !== this.settings.region || previous.includeAdult !== this.settings.includeAdult) this.tmdb.clear()
        this.bump()
      }),
      api.ui.onLanguageChanged(() => { this.tmdb.clear(); this.bump() })
    )
    this.observe()
    void this.refreshCredential()
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  /** `subscribe` and `version` bound once, for `useSyncExternalStore`. */
  readonly subscribeStable = (listener: () => void): (() => void) => this.subscribe(listener)
  readonly getVersion = (): number => this.version

  private bump(): void {
    if (this.disposed) return
    this.version++
    for (const listener of [...this.listeners]) listener()
  }

  get state(): CinemaState { return this.persistence.getState() }

  async refreshCredential(): Promise<void> {
    try {
      const result = await this.api.backend.call<{ state: 'absent' | 'ok' | 'unreadable' }>('tmdb.state')
      this.credential = result.state
    } catch {
      this.credential = 'unreadable'
    }
    this.tmdb.clear()
    this.bump()
    this.queueMatches()
  }

  private observe(): void {
    const root = normalizeFolder(this.settings.libraryPath)
    if (root === this.observedRoot) return
    this.observedRoot = root
    this.offObserver?.()
    void this.observer?.dispose().catch(() => {})
    this.observer = null
    this.scanned = EMPTY_LIBRARY
    this.relink()
    this.buildLibrary = createLibraryBuilder()
    if (!root) { this.indexStatus = 'ready'; this.bump(); return }
    this.indexStatus = 'loading'
    const observer = createIndexObserver(this.api, { pathPrefix: root, fields: ['mtimeMs', 'size'] })
    this.observer = observer
    const read = (): void => {
      const snapshot = observer.getSnapshot()
      this.indexStatus = snapshot.status
      this.scanned = this.buildLibrary(snapshot.entries, root)
      this.relink()
      this.bump()
      this.queueMatches()
    }
    this.offObserver = observer.subscribe(read)
    read()
  }

  private relink(): void {
    this.assignedFrom = this.state.files
    this.library = assignFiles(this.scanned, this.assignedFrom)
  }

  /** Saves each open tab's page so a restored tab reopens where it was (22 Nov). */
  private scheduleRoutesSave(): void {
    if (this.routesTimer) clearTimeout(this.routesTimer)
    this.routesTimer = setTimeout(() => { this.routesTimer = null; this.saveRoutes() }, ROUTES_SAVE_DELAY_MS)
  }

  saveRoutes(): void {
    const open = new Set([MAIN_INSTANCE, ...this.api.workspace.getOpenMainTabs()])
    const next = Object.fromEntries(Object.entries(this.navigation.routes()).filter(([instanceId]) => open.has(instanceId)).slice(0, TAB_ROUTES_MAX))
    const saved = normalizeTabRoutes((this.api.settings.get() as Record<string, unknown>).tabRoutes)
    const same = Object.keys(next).length === Object.keys(saved).length && Object.entries(next).every(([id, route]) => saved[id] && sameRoute(saved[id], route))
    if (!same) void this.api.settings.set('tabRoutes', next).catch(() => {})
  }

  /** Plays a YouTube trailer inside the focused Cinema tab (or `instanceId`), opening the tab first when needed. */
  playTrailer(key: string, title: string, instanceId?: string): void {
    if (!/^[A-Za-z0-9_-]{6,20}$/.test(key)) return
    const target = instanceId ?? this.targetInstance()
    this.trailer = { key, title, instanceId: target }
    this.api.workspace.openMainTab(target === MAIN_INSTANCE ? {} : { instanceId: target })
    this.bump()
  }

  setTabTitle(instanceId: string, title: string): void {
    if (this.tabTitles.get(instanceId) === title) return
    this.tabTitles.set(instanceId, title)
    this.bump()
  }

  closeTrailer(): void {
    if (!this.trailer) return
    this.trailer = null
    this.bump()
  }

  remember(key: string, value: TitleDetail | PersonDetail | EpisodeDetail): void {
    if (this.loaded.get(key) === value) return
    this.loaded.set(key, value)
    if (this.loaded.size > 100) this.loaded.delete(this.loaded.keys().next().value!)
    this.bump()
  }

  // ---- watchlist -----------------------------------------------------------

  isListed(title: { media: Media; id: number }): boolean {
    const list = this.state.myList
    if (this.listedIndex?.list !== list) this.listedIndex = { list, keys: new Set(list.map(titleKey)) }
    return this.listedIndex.keys.has(titleKey(title))
  }

  toggleListed(title: TitleCard | SavedTitle): void {
    const saved = 'overview' in title ? toSaved(title) : title
    this.persistence.update((state) => toggleListed(state, saved), { list: true })
  }

  // ---- library matches -------------------------------------------------------

  match(item: LocalItem): Match | null | undefined {
    return this.state.matches[item.key]
  }

  /** The local item that a TMDB title is, if the library holds it. */
  localFor(media: Media, id: number): LocalItem | undefined {
    const { library } = this
    const { matches } = this.state
    if (this.localIndex?.library !== library || this.localIndex.matches !== matches) {
      // The first library item matched to a title wins, as the scan before 30 Nov did.
      const byTitle = new Map<string, LocalItem>()
      for (const item of library.items) {
        const match = matches[item.key]
        if (!match) continue
        const key = titleKey(match)
        if (!byTitle.has(key)) byTitle.set(key, item)
      }
      this.localIndex = { library, matches, byTitle }
    }
    return this.localIndex.byTitle.get(`${media}:${id}`)
  }

  // ---- downloaded files ------------------------------------------------------

  /** Library files the user attached to this film become its own, with what the user said about each (8 Dec: nothing is copied). */
  attachFiles(card: TitleCard, added: ReadonlyArray<{ path: string; info: Omit<FileInfo, 'title'> }>): void {
    if (!added.length) return
    const year = card.year ? Number(card.year) : null
    const key = movieKey(card.title, year, normalizeKey)
    this.persistence.update((state) => {
      let next = state
      for (const { path, info } of added) next = withFileInfo(next, path, { ...info, title: { key, title: card.title, year } })
      return { ...next, matches: { ...next.matches, [key]: { ...toSaved(card), manual: true } } }
    }, { files: added.map((entry) => entry.path), matchKeys: [key] })
  }

  /** Attached files go back to the film their names point to; language, subtitles and note stay. */
  detachFiles(paths: readonly string[]): void {
    if (!paths.length) return
    this.persistence.update((state) => {
      let next = state
      for (const path of paths) { const info = next.files[path]; if (info) next = withFileInfo(next, path, { ...info, title: undefined }) }
      return next
    }, { files: [...paths] })
  }

  /** True when the file joined this item by attaching, so detaching moves it away; false when its own name already points there. */
  detachable(path: string, key: string): boolean {
    if (this.state.files[path]?.title?.key !== key) return false
    return !this.scanned.byKey.get(key)?.files.some((file) => file.path === path)
  }

  fileInfo(path: string): FileInfo | undefined {
    return this.state.files[path]
  }

  /** Changes the language, subtitles or note of one file; which film it belongs to stays. */
  setFileInfo(path: string, info: Omit<FileInfo, 'title'>): void {
    this.persistence.update((state) => withFileInfo(state, path, { ...info, title: state.files[path]?.title }), { files: [path] })
  }

  identify(item: LocalItem, card: TitleCard | null): void {
    this.persistence.update((state) => ({ ...state, matches: { ...state.matches, [item.key]: card ? { ...toSaved(card), manual: true } : null } }), { matchKeys: [item.key] })
  }

  private queueMatches(): void {
    if (this.credential !== 'ok' || this.disposed) return
    const matches = this.state.matches
    for (const item of this.library.items) {
      if (item.key in matches || this.matching.has(item.key)) continue
      this.matching.add(item.key)
      this.matchQueue.push(item)
    }
    this.pump()
  }

  private pump(): void {
    while (this.matchActive < MATCH_PARALLEL && this.matchQueue.length) {
      const item = this.matchQueue.shift()!
      this.matchActive++
      void this.findMatch(item).finally(() => {
        this.matchActive--
        if (!this.matchResults.has(item.key)) this.matching.delete(item.key)
        this.pump()
      })
    }
  }

  private async findMatch(item: LocalItem): Promise<void> {
    try {
      const query: Record<string, string | number | boolean> = { query: item.title, include_adult: this.settings.includeAdult }
      if (item.year !== null) query[item.kind === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = item.year
      let page = toPage(await this.tmdb.get(`search/${item.kind}`, query), item.kind)
      // A year off by one (a festival premiere) or written wrong still finds the title.
      if (!page.results.length && item.year !== null) page = toPage(await this.tmdb.get(`search/${item.kind}`, { query: item.title, include_adult: this.settings.includeAdult }), item.kind)
      if (this.disposed || item.key in this.state.matches) return
      const best = bestMatch(page.results, item.title, item.year)
      this.matchResults.set(item.key, best ? toSaved(best) : null)
      this.matchTimer ??= setTimeout(() => this.saveMatches(), MATCH_BATCH_MS)
    } catch {
      // A failed search (offline, rate limit) is tried again on the next library or credential change.
    }
  }

  /** Saves the automatic matches found so far; a match already there (one picked by hand meanwhile) stays. */
  private saveMatches(): void {
    if (this.matchTimer) { clearTimeout(this.matchTimer); this.matchTimer = null }
    if (!this.matchResults.size) return
    const results = [...this.matchResults]
    this.matchResults.clear()
    for (const [key] of results) this.matching.delete(key)
    this.ownWrite = true
    try {
      this.persistence.update((state) => {
        const fresh = results.filter(([key]) => !(key in state.matches))
        return fresh.length ? { ...state, matches: { ...state.matches, ...Object.fromEntries(fresh) } } : state
      }, { matchKeys: results.map(([key]) => key) })
    } finally { this.ownWrite = false }
  }

  /** Writes everything not yet saved, for the window closing. */
  flush(): Promise<void> {
    this.saveMatches()
    return this.persistence.flush()
  }

  // ---- navigation ----------------------------------------------------------

  /** Shows a route in the focused Cinema tab, else the main one; `newTab` opens a tab of its own. */
  go(route: Route, options: { newTab?: boolean; instanceId?: string } = {}): void {
    if (options.newTab) {
      const instanceId = `tab-${Math.random().toString(36).slice(2, 10)}`
      this.navigation.reset(instanceId, route)
      this.api.workspace.openMainTab({ instanceId, newTab: true })
      return
    }
    const instanceId = options.instanceId ?? this.targetInstance()
    this.navigation.push(instanceId, route)
    this.api.workspace.openMainTab(instanceId === MAIN_INSTANCE ? {} : { instanceId })
  }

  targetInstance(): string {
    const active = this.api.getState().activePluginTab
    if (active?.pluginId === this.api.pluginId) return active.instanceId ?? MAIN_INSTANCE
    return this.navigation.lastFocused ?? MAIN_INSTANCE
  }

  async dispose(): Promise<void> {
    this.saveMatches()
    if (this.routesTimer) { clearTimeout(this.routesTimer); this.routesTimer = null; this.saveRoutes() }
    this.disposed = true
    for (const off of this.offs.splice(0)) off()
    this.offObserver?.()
    await Promise.all([this.observer?.dispose().catch(() => {}), this.persistence.dispose()])
    this.listeners.clear()
  }
}

let current: CinemaStore | null = null

export function getStore(api: ValleyPluginApi): CinemaStore {
  current ??= new CinemaStore(api)
  return current
}

export function currentStore(): CinemaStore {
  if (!current) throw new Error('Cinema is not registered')
  return current
}

export async function disposeStore(): Promise<void> {
  const store = current
  current = null
  await store?.dispose()
}
