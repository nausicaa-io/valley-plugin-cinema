import { React, api } from '../runtime'
import { currentStore, type CinemaStore } from '../data/store'
import type { TmdbQuery } from '../data/tmdbClient'
import { toPage, type Media, type Page, type TitleCard } from '../model/tmdb'

/** The shared store, re-rendering the caller whenever it changes. */
export function useStore(): CinemaStore {
  const store = currentStore()
  const [, setVersion] = React.useState(store.version)
  React.useEffect(() => store.subscribe(() => setVersion(store.version)), [store])
  return store
}

export type Async<T> = { status: 'loading' } | { status: 'ready'; value: T } | { status: 'error'; code: string }

/** Runs `load` whenever `key` changes (and the language does); the last answer wins. */
export function useAsync<T>(key: string | null, load: () => Promise<T>): Async<T> {
  const [state, setState] = React.useState<Async<T>>({ status: 'loading' })
  const [language, setLanguage] = React.useState(() => api.ui.language())
  React.useEffect(() => api.ui.onLanguageChanged(() => setLanguage(api.ui.language())), [])
  React.useEffect(() => {
    if (key === null) return
    let live = true
    setState({ status: 'loading' })
    load().then(
      (value) => { if (live) setState({ status: 'ready', value }) },
      (error: unknown) => { if (live) setState({ status: 'error', code: String((error as { code?: unknown })?.code ?? 'ERROR') }) }
    )
    return () => { live = false }
  }, [key, language])
  return state
}

export interface PageSource {
  path: string
  query?: TmdbQuery
  media?: Media
}

/** One TMDB list page as cards; waits while no credential is stored. */
export function useTmdbPage(source: PageSource | null, page = 1): Async<Page<TitleCard>> {
  const store = useStore()
  const ready = store.credential === 'ok'
  const key = source && ready ? `${source.path}|${JSON.stringify(source.query ?? {})}|${page}|${store.settings.region}|${store.settings.includeAdult}` : null
  return useAsync(key, async () => toPage(await store.tmdb.get(source!.path, { ...source!.query, page }), source!.media))
}

/** Every page loaded so far of a TMDB list, for grids with Load more. */
export function usePagedTmdb(source: PageSource | null): { cards: TitleCard[]; loading: boolean; error: string | null; more: (() => void) | null } {
  const store = useStore()
  const sourceKey = source ? `${source.path}|${JSON.stringify(source.query ?? {})}|${store.settings.region}|${store.credential}` : ''
  const [pages, setPages] = React.useState<Page<TitleCard>[]>([])
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const generation = React.useRef(0)
  const load = React.useCallback((page: number) => {
    if (!source || store.credential !== 'ok') return
    const run = ++generation.current
    setLoading(true)
    store.tmdb.get(source.path, { ...source.query, page }).then(
      (raw) => {
        if (run !== generation.current) return
        setPages((current) => [...current.filter((entry) => entry.page < page), toPage(raw, source.media)])
        setLoading(false)
        setError(null)
      },
      (failure: unknown) => {
        if (run !== generation.current) return
        setLoading(false)
        setError(String((failure as { code?: unknown })?.code ?? 'ERROR'))
      }
    )
  }, [sourceKey])
  React.useEffect(() => { setPages([]); setError(null); load(1) }, [sourceKey])
  const seen = new Set<string>()
  const cards = pages.flatMap((page) => page.results).filter((card) => {
    const id = `${card.media}:${card.id}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  const last = pages[pages.length - 1]
  return { cards, loading, error, more: last && last.page < last.totalPages && !loading ? () => load(last.page + 1) : null }
}

export const isNewTab = (event: { metaKey: boolean; ctrlKey: boolean; button?: number }): boolean => event.metaKey || event.ctrlKey || event.button === 1
