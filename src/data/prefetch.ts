import { React } from '../runtime'
import { currentStore, type CinemaStore } from './store'
import { prefetchImage } from './images'
import type { Route } from './navigation'
import { detailQuery, personQuery, toPage } from '../model/tmdb'
import { BROWSE_SHELVES, HOME_SHELVES, discoverSource } from '../ui/shelves'

/** How long the pointer rests on a control before its page is fetched ahead (30 Nov). */
export const DWELL_MS = 120
/** Posters fetched ahead for a list: about the first two rows of a wide grid. */
export const PREFETCH_POSTERS = 12

/** The art a card already knows, fetched with its page so the banner is there when it opens. */
export interface PrefetchArt {
  backdrop?: string | null
  poster?: string | null
}

function list(store: CinemaStore, path: string, query: Record<string, string | number | boolean | undefined>, media?: 'movie' | 'tv'): void {
  void store.tmdb.get(path, { ...query, page: 1 }).then((raw) => {
    for (const card of toPage(raw, media).results.slice(0, PREFETCH_POSTERS)) void prefetchImage({ tmdb: card.poster, size: 'w342' })
  }).catch(() => {})
}

/**
 * Fetches what a route will show before it is opened: the list and its first
 * posters for a filter or a place, the details and banner for a title, the
 * details for a person. Every answer lands in the caches the page reads, so
 * the click draws at once; nothing is shown and nothing changes.
 */
export function prefetchRoute(route: Route, art: PrefetchArt = {}): void {
  let store: CinemaStore
  try { store = currentStore() } catch { return }
  if (store.credential !== 'ok') return
  // Repeated hovers cost nothing: answers and images already known are shared, not asked again.
  const region = store.settings.region
  switch (route.page) {
    case 'genre': {
      const source = discoverSource(route, region)
      list(store, source.path, source.query ?? {}, source.media)
      break
    }
    case 'browse': {
      const hero = BROWSE_SHELVES[route.media][0].source(region)
      list(store, hero.path, hero.query ?? {}, hero.media)
      void store.tmdb.get(`genre/${route.media}/list`).catch(() => {})
      break
    }
    case 'home': {
      const hero = HOME_SHELVES[0].source(region)
      list(store, hero.path, hero.query ?? {}, hero.media)
      break
    }
    case 'title': {
      void store.tmdb.get(`${route.media}/${route.id}`, detailQuery(route.media)).catch(() => {})
      if (art.backdrop) void prefetchImage({ tmdb: art.backdrop, size: 'w1280' })
      break
    }
    case 'person':
      void store.tmdb.get(`person/${route.id}`, personQuery()).catch(() => {})
      break
    default:
  }
}

export interface HoverPrefetch {
  /** From `onPointerEnter`: fetches `route` ahead once the pointer rests on the control. */
  enter(event: { pointerType?: string }, route: Route | null, art?: PrefetchArt): void
  /** From `onPointerLeave`: passing over a control on the way elsewhere fetches nothing. */
  leave(): void
}

/** One hover-prefetch timer for a view's controls (30 Nov). */
export function useHoverPrefetch(): HoverPrefetch {
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  return React.useMemo<HoverPrefetch>(() => ({
    enter(event, route, art) {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
      if (!route || event.pointerType === 'touch') return
      timer.current = setTimeout(() => { timer.current = null; prefetchRoute(route, art) }, DWELL_MS)
    },
    leave() {
      if (timer.current) clearTimeout(timer.current)
      timer.current = null
    }
  }), [])
}
