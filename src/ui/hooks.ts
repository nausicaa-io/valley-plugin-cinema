import type { ComponentType, ReactElement } from 'react'
import { React, api } from '../runtime'
import { currentStore, type CinemaStore } from '../data/store'
import type { TmdbQuery } from '../data/tmdbClient'
import { toPage, type Media, type Page, type TitleCard } from '../model/tmdb'

/** The shared store, re-rendering the caller whenever it changes. Prefer `useStoreValue` for what a view reads. */
export function useStore(): CinemaStore {
  const store = currentStore()
  React.useSyncExternalStore(store.subscribeStable, store.getVersion)
  return store
}

/**
 * One value read from the store (30 Nov): the caller re-renders only when that
 * value changes (by `Object.is`, or `equal`), not on every change elsewhere.
 * A grid of cards no longer redraws because a match arrived for another title.
 */
export function useStoreValue<T>(select: (store: CinemaStore) => T, equal: (a: T, b: T) => boolean = Object.is): T {
  const store = currentStore()
  const cache = React.useRef<{ version: number; select: (store: CinemaStore) => T; value: T } | null>(null)
  const read = (): T => {
    const last = cache.current
    if (last && last.version === store.version && last.select === select) return last.value
    const value = select(store)
    if (last && equal(last.value, value)) { cache.current = { version: store.version, select, value: last.value }; return last.value }
    cache.current = { version: store.version, select, value }
    return value
  }
  return React.useSyncExternalStore(store.subscribeStable, read)
}

/**
 * `React.memo` for a component defined at module level: the host's React is
 * bound in `register`, after modules load, so the memo is made on first use.
 */
export function lazyMemo<P extends object>(component: (props: P) => ReactElement | null): (props: P) => ReactElement {
  let memoized: ComponentType<P> | null = null
  const Memo = (props: P): ReactElement => {
    memoized ??= React.memo(component) as unknown as ComponentType<P>
    return React.createElement(memoized, props)
  }
  Memo.displayName = component.name
  return Memo
}

/**
 * The store, redrawing the caller only when the key state, settings, library,
 * matches or the list change (30 Nov): never for navigation in another tab, a
 * loaded page or the trailer. For views that read several of those.
 */
export function useStoreData(): CinemaStore {
  const store = currentStore()
  useStoreValue((value) => [value.credential, value.settings, value.library, value.state.matches, value.state.myList, value.indexStatus] as const, sameList)
  return store
}

export const sameList = <T,>(a: readonly T[], b: readonly T[]): boolean => a.length === b.length && a.every((value, index) => Object.is(value, b[index]))

export type Async<T> = { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error'; code: string }

const LOADING: Async<never> = { status: 'loading' }

function useLanguage(): string {
  const [language, setLanguage] = React.useState(() => api.ui.language())
  React.useEffect(() => api.ui.onLanguageChanged(() => setLanguage(api.ui.language())), [])
  return language
}

/**
 * Runs `load` whenever `key` changes (and the language does); the last answer
 * wins. `peek` returns the value when it is already known (30 Nov), so a page
 * seen before is drawn in its first frame instead of after a loading frame.
 */
export function useAsync<T>(key: string | null, load: () => Promise<T>, peek?: () => T | undefined): Async<T> {
  const language = useLanguage()
  const stamp = key === null ? null : `${language}|${key}`
  const known = (): Async<T> | null => {
    if (!peek || stamp === null) return null
    try {
      const value = peek()
      return value === undefined ? null : { status: 'ready', value }
    } catch { return null }
  }
  const [state, setState] = React.useState<{ stamp: string | null; value: Async<T> }>(() => ({ stamp, value: known() ?? LOADING }))
  React.useEffect(() => {
    if (key === null) return
    let live = true
    const ready = state.stamp === stamp && state.value.status === 'ready'
    if (!ready) {
      const value = known()
      if (value) { setState({ stamp, value }); return }
      if (state.stamp !== stamp || state.value.status !== 'loading') setState({ stamp, value: LOADING })
    }
    load().then(
      (value) => { if (live) setState((current) => (current.stamp === stamp && current.value.status === 'ready' && current.value.value === value ? current : { stamp, value: { status: 'ready', value } })) },
      (error: unknown) => { if (live) setState({ stamp, value: { status: 'error', code: String((error as { code?: unknown })?.code ?? 'ERROR') } }) }
    )
    return () => { live = false }
  }, [stamp])
  if (state.stamp !== stamp) return known() ?? LOADING
  return state.value
}

export interface PageSource {
  path: string
  query?: TmdbQuery
  media?: Media
}

const pageCache = new WeakMap<object, Map<string, Page<TitleCard>>>()

/** `toPage` once per answer and media: views that remount on a cached list reuse the same cards. */
export function cardsOf(raw: unknown, media: Media | undefined): Page<TitleCard> {
  if (!raw || typeof raw !== 'object') return toPage(raw, media)
  let byMedia = pageCache.get(raw)
  if (!byMedia) { byMedia = new Map(); pageCache.set(raw, byMedia) }
  const key = media ?? ''
  let page = byMedia.get(key)
  if (!page) { page = toPage(raw, media); byMedia.set(key, page) }
  return page
}

const derivedCache = new WeakMap<object, Map<string, unknown>>()

/**
 * A normalized view of one TMDB answer, made once per answer and `key` (30 Nov):
 * the title page, Properties and the footer share one `toDetail` result.
 */
export function derived<T>(raw: unknown, key: string, make: () => T): T {
  if (!raw || typeof raw !== 'object') return make()
  let byKey = derivedCache.get(raw)
  if (!byKey) { byKey = new Map(); derivedCache.set(raw, byKey) }
  if (byKey.has(key)) return byKey.get(key) as T
  const value = make()
  byKey.set(key, value)
  return value
}

/** `useAsync` for one TMDB read: `make` turns the answer into the view's value; an answer already in memory is drawn at once. */
export function useTmdbValue<T>(key: string | null, path: string, query: TmdbQuery | undefined, make: (raw: unknown) => T): Async<T> {
  const store = currentStore()
  return useAsync(key, async () => make(await store.tmdb.get(path, query)), () => {
    const raw = store.tmdb.peek(path, query)
    return raw === undefined ? undefined : make(raw)
  })
}

const useCredentialReady = (): boolean => useStoreValue((store) => store.credential === 'ok')
const useRegion = (): string => useStoreValue((store) => store.settings.region)
const useIncludeAdult = (): boolean => useStoreValue((store) => store.settings.includeAdult)

/** One TMDB list page as cards; waits while no credential is stored. */
export function useTmdbPage(source: PageSource | null, page = 1): Async<Page<TitleCard>> {
  const store = currentStore()
  const ready = useCredentialReady()
  const region = useRegion()
  const adult = useIncludeAdult()
  const key = source && ready ? `${source.path}|${JSON.stringify(source.query ?? {})}|${page}|${region}|${adult}` : null
  const query = (): TmdbQuery => ({ ...source!.query, page })
  return useAsync(
    key,
    async () => cardsOf(await store.tmdb.get(source!.path, query()), source!.media),
    () => { const raw = store.tmdb.peek(source!.path, query()); return raw === undefined ? undefined : cardsOf(raw, source!.media) }
  )
}

/** The next page of a list, asked for while the browser is idle so Load more answers at once. */
function prefetchPage(store: CinemaStore, source: PageSource, page: number): void {
  const view = globalThis as typeof globalThis & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }
  const run = (): void => { void store.tmdb.get(source.path, { ...source.query, page }).catch(() => {}) }
  if (view.requestIdleCallback) view.requestIdleCallback(run, { timeout: 2000 })
  else setTimeout(run, 300)
}

/** Every page loaded so far of a TMDB list, for grids with Load more. */
export function usePagedTmdb(source: PageSource | null): { cards: TitleCard[]; loaded: boolean; loading: boolean; error: string | null; more: (() => void) | null } {
  const store = currentStore()
  const region = useRegion()
  const credential = useStoreValue((value) => value.credential)
  const sourceKey = source ? `${source.path}|${JSON.stringify(source.query ?? {})}|${region}|${credential}` : ''
  const firstKnown = (): Page<TitleCard>[] => {
    if (!source || credential !== 'ok') return []
    const raw = store.tmdb.peek(source.path, { ...source.query, page: 1 })
    return raw === undefined ? [] : [cardsOf(raw, source.media)]
  }
  const [state, setState] = React.useState<{ key: string; pages: Page<TitleCard>[] }>(() => ({ key: sourceKey, pages: firstKnown() }))
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const generation = React.useRef(0)
  const load = React.useCallback((page: number) => {
    if (!source || store.credential !== 'ok') return
    const run = ++generation.current
    const known = store.tmdb.peek(source.path, { ...source.query, page })
    const accept = (raw: unknown): void => {
      const next = cardsOf(raw, source.media)
      setState((current) => ({ key: sourceKey, pages: [...(current.key === sourceKey ? current.pages : []).filter((entry) => entry.page < page), next] }))
      setLoading(false)
      setError(null)
      if (next.page < next.totalPages) prefetchPage(store, source, next.page + 1)
    }
    if (known !== undefined) { accept(known); return }
    setLoading(true)
    store.tmdb.get(source.path, { ...source.query, page }).then(
      (raw) => { if (run === generation.current) accept(raw) },
      (failure: unknown) => {
        if (run !== generation.current) return
        setLoading(false)
        setError(String((failure as { code?: unknown })?.code ?? 'ERROR'))
      }
    )
  }, [sourceKey])
  React.useEffect(() => {
    setError(null)
    if (state.key === sourceKey && state.pages.length) {
      const last = state.pages[state.pages.length - 1]
      if (source && last.page < last.totalPages) prefetchPage(store, source, last.page + 1)
      return
    }
    setState({ key: sourceKey, pages: [] })
    load(1)
  }, [sourceKey])
  const pages = state.key === sourceKey ? state.pages : []
  const cards = React.useMemo(() => {
    const seen = new Set<string>()
    return pages.flatMap((page) => page.results).filter((card) => {
      const id = `${card.media}:${card.id}`
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
  }, [pages])
  const last = pages[pages.length - 1]
  return { cards, loaded: pages.length > 0, loading, error, more: last && last.page < last.totalPages && !loading ? () => load(last.page + 1) : null }
}

export const isNewTab = (event: { metaKey: boolean; ctrlKey: boolean; button?: number }): boolean => event.metaKey || event.ctrlKey || event.button === 1
