import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent } from 'react'
import { React, api } from '../runtime'
import { uiText } from '../localization'
import { MAIN_INSTANCE, RATING_MAX, RATING_MIN, YEAR_MIN, discoverRoute, sameRoute, type Route } from '../data/navigation'
import { toGenres, type Genre } from '../model/tmdb'
import { currentStore } from '../data/store'
import { prefetchRoute, useHoverPrefetch } from '../data/prefetch'
import { isNewTab, sameList, useAsync, useStoreValue } from './hooks'
import { Bookmark, Download, Film, Home, Search, Tv, X } from './icons'

function Row({ icon, label, count, route, active, onClick }: { icon: ReactNode; label: string; count?: number; route?: Route; active: boolean; onClick?: (event: ReactMouseEvent) => void }): ReactElement {
  const store = currentStore()
  const hover = useHoverPrefetch()
  const open = (event: ReactMouseEvent): void => {
    if (onClick) onClick(event)
    else if (route) store.go(route, { newTab: isNewTab(event) })
  }
  return (
    <button type="button" className={`cn-nav-row${active ? ' selected' : ''}`} onClick={open} onAuxClick={(event) => { if (event.button === 1) open(event) }} onPointerEnter={(event) => hover.enter(event, active ? null : route ?? null)} onPointerLeave={hover.leave} title={label}>
      <span className="cn-nav-icon" aria-hidden="true">{icon}</span>
      <span className="cn-nav-label">{label}</span>
      {count !== undefined && <span className="cn-nav-count">{count}</span>}
    </button>
  )
}

const RATING_STEP = 0.5
const ratingText = (value: number): string => value.toFixed(1)

/**
 * The rating range (30 Nov): one track from 1 to 10 with two thumbs in 0.5
 * steps. Dragging shows the values at once and applies them on release; arrow
 * keys move a thumb by 0.5 and Page Up / Page Down by 1.
 */
function RatingRange({ value, onCommit, onPreview }: { value: [number, number]; onCommit: (value: [number, number]) => void; onPreview?: (value: [number, number]) => void }): ReactElement {
  const [draft, setDraftState] = React.useState<[number, number]>(value)
  const draftRef = React.useRef(draft)
  const dragging = React.useRef<0 | 1 | null>(null)
  // While a thumb rests mid-drag, the list it would show is fetched ahead (30 Nov), so the release draws at once.
  const preview = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const stopPreview = (): void => { if (preview.current) { clearTimeout(preview.current); preview.current = null } }
  React.useEffect(() => stopPreview, [])
  const track = React.useRef<HTMLDivElement>(null)
  const setDraft = (next: [number, number]): void => { draftRef.current = next; setDraftState(next) }
  React.useEffect(() => { if (dragging.current === null) setDraft(value) }, [value[0], value[1]])
  const snap = (raw: number): number => Math.min(RATING_MAX, Math.max(RATING_MIN, Math.round(raw / RATING_STEP) * RATING_STEP))
  const moved = (index: 0 | 1, raw: number): [number, number] => {
    const [low, high] = draftRef.current
    const next = snap(raw)
    return index === 0 ? [Math.min(next, high), high] : [low, Math.max(next, low)]
  }
  const at = (clientX: number): number => {
    const box = track.current!.getBoundingClientRect()
    return RATING_MIN + ((clientX - box.left) / Math.max(1, box.width)) * (RATING_MAX - RATING_MIN)
  }
  const commit = (next: [number, number]): void => { if (next[0] !== value[0] || next[1] !== value[1]) onCommit(next) }
  const percent = (amount: number): number => ((amount - RATING_MIN) / (RATING_MAX - RATING_MIN)) * 100
  const key = (index: 0 | 1) => (event: React.KeyboardEvent): void => {
    const current = draftRef.current[index]
    const delta: Record<string, number> = { ArrowLeft: -RATING_STEP, ArrowDown: -RATING_STEP, ArrowRight: RATING_STEP, ArrowUp: RATING_STEP, PageDown: -1, PageUp: 1 }
    let next: number | null = event.key in delta ? current + delta[event.key] : event.key === 'Home' ? RATING_MIN : event.key === 'End' ? RATING_MAX : null
    if (next === null) return
    event.preventDefault()
    next = snap(next)
    const range = moved(index, next)
    setDraft(range)
    commit(range)
  }
  return (
    <>
      <div className="cn-nav-section cn-filter-head">
        <span>{uiText('nav.rating')}</span>
        <span className="cn-range-value">★ {ratingText(draft[0])} – {ratingText(draft[1])}</span>
      </div>
      <div
        ref={track}
        className="cn-range"
        onPointerDown={(event) => {
          if (event.button !== 0) return
          const raw = snap(at(event.clientX))
          const [low, high] = draftRef.current
          const index: 0 | 1 = raw <= low ? 0 : raw >= high ? 1 : raw - low <= high - raw ? 0 : 1
          dragging.current = index
          event.currentTarget.setPointerCapture(event.pointerId)
          ;(event.currentTarget.querySelectorAll<HTMLElement>('.cn-range-thumb')[index])?.focus()
          setDraft(moved(index, raw))
        }}
        onPointerMove={(event) => {
          if (dragging.current === null) return
          const next = moved(dragging.current, at(event.clientX))
          if (next[0] === draftRef.current[0] && next[1] === draftRef.current[1]) return
          setDraft(next)
          stopPreview()
          if (onPreview) preview.current = setTimeout(() => { preview.current = null; onPreview(draftRef.current) }, 150)
        }}
        onPointerUp={() => { stopPreview(); if (dragging.current === null) return; dragging.current = null; commit(draftRef.current) }}
        onPointerCancel={() => { stopPreview(); dragging.current = null; setDraft(value) }}
      >
        <span className="cn-range-track" aria-hidden="true" />
        <span className="cn-range-fill" aria-hidden="true" style={{ left: `${percent(draft[0])}%`, right: `${100 - percent(draft[1])}%` }} />
        {([0, 1] as const).map((index) => (
          <span
            key={index}
            role="slider"
            tabIndex={0}
            className="cn-range-thumb"
            style={{ left: `${percent(draft[index])}%` }}
            aria-label={uiText(index === 0 ? 'nav.ratingLow' : 'nav.ratingHigh')}
            aria-valuemin={RATING_MIN}
            aria-valuemax={RATING_MAX}
            aria-valuenow={draft[index]}
            aria-valuetext={ratingText(draft[index])}
            onKeyDown={key(index)}
          />
        ))}
      </div>
    </>
  )
}

/**
 * Cinema's left sidebar: the plugin name with the open-page button, a search
 * field and the places: Home, Films, Series, My list, Downloads (the library
 * folder) and the genres. Rows open in the focused Cinema tab; ⌘-click opens a new one.
 * Filters (30 Nov) show only while the focused tab is on Films or Series (or
 * their filtered page): genre chips that toggle (a title has all picked
 * genres), a two-thumb rating range and a year range.
 */
export function Panel(): ReactElement {
  const store = currentStore()
  const [query, setQuery] = React.useState('')
  const active = api.getState().activePluginTab
  const [, refresh] = React.useState(0)
  React.useEffect(() => api.subscribeState(['activePluginTab'], () => refresh((value) => value + 1)), [])
  // Only what the sidebar shows (30 Nov): the focused tab's page, the key state and the two counts.
  const [current, credential, listCount, libraryCount] = useStoreValue((value) => {
    const focused = active?.pluginId === api.pluginId ? active.instanceId ?? MAIN_INSTANCE : value.navigation.lastFocused ?? MAIN_INSTANCE
    return [active?.pluginId === api.pluginId ? value.navigation.route(focused) : null, value.credential, value.state.myList.length, value.library.items.length] as const
  }, sameList)
  const is = (route: Route): boolean => current !== null && sameRoute(current, route)
  const genres = useAsync(credential === 'ok' ? 'panel-genres' : null, async () => {
    const [movie, tv] = await Promise.all([store.tmdb.get('genre/movie/list'), store.tmdb.get('genre/tv/list')])
    return { movie: toGenres(movie), tv: toGenres(tv) }
  }, () => {
    const movie = store.tmdb.peek('genre/movie/list')
    const tv = store.tmdb.peek('genre/tv/list')
    return movie === undefined || tv === undefined ? undefined : { movie: toGenres(movie), tv: toGenres(tv) }
  })

  const filtered = current && (current.page === 'browse' || current.page === 'genre') ? current : null
  const picked = filtered?.page === 'genre' ? filtered.genres : []
  const rating: [number, number] = filtered?.page === 'genre' && filtered.rating ? filtered.rating : [RATING_MIN, RATING_MAX]
  const years: [number | null, number | null] = filtered?.page === 'genre' && filtered.years ? filtered.years : [null, null]
  const routeFor = (next: { genres?: readonly Genre[]; rating?: [number, number]; years?: [number | null, number | null] }): Route | null => (filtered ? discoverRoute(filtered.media, next.genres ?? picked, next.rating ?? rating, next.years ?? years) : null)
  const apply = (next: { genres?: readonly Genre[]; rating?: [number, number]; years?: [number | null, number | null] }): void => {
    const route = routeFor(next)
    if (route) store.go(route)
  }
  const toggled = (genre: Genre, all: readonly Genre[]): Genre[] => {
    const on = picked.some((item) => item.id === genre.id)
    return all.filter((item) => item.id === genre.id ? !on : picked.some((p) => p.id === item.id))
  }
  const toggleGenre = (genre: Genre, all: readonly Genre[], event: ReactMouseEvent): void => {
    if (!filtered) return
    if (isNewTab(event)) { store.go({ page: 'genre', media: filtered.media, genres: [genre] }, { newTab: true }); return }
    apply({ genres: toggled(genre, all) })
  }
  const hover = useHoverPrefetch()
  const used = picked.length > 0 || rating[0] > RATING_MIN || rating[1] < RATING_MAX || years[0] !== null || years[1] !== null
  const { SelectField } = api.ui.settings
  const thisYear = new Date().getFullYear()
  const anyYear = uiText('nav.anyYear')
  const yearOptions = React.useMemo(() => [{ value: 'any', label: anyYear }, ...Array.from({ length: thisYear + 3 - YEAR_MIN + 1 }, (_, index) => String(thisYear + 3 - index)).map((value) => ({ value, label: value }))], [anyYear, thisYear])
  const pickYear = (side: 0 | 1, value: string): void => {
    const next: [number | null, number | null] = [years[0], years[1]]
    next[side] = value === 'any' ? null : Number(value)
    if (next[0] !== null && next[1] !== null && next[0] > next[1]) next[side === 0 ? 1 : 0] = next[side]
    apply({ years: next })
  }

  const submit = (): void => {
    if (query.trim()) store.go({ page: 'search', query: query.trim() })
  }

  return (
    <div className="cn-panel">
      <div className="panel-header">
        <span className="panel-title">{uiText('plugin.name')}</span>
        <button
          type="button"
          className="plugin-open-page"
          onClick={(event) => api.workspace.openMainTab(isNewTab(event) ? { newTab: true } : undefined)}
          aria-label={uiText('command.open')}
          title={uiText('command.open')}
        />
      </div>
      <div className="search-field-row">
        <div className="search-field">
          <Search className="search-field-icon" />
          <input
            className="search-field-input"
            type="search"
            value={query}
            placeholder={uiText('search.placeholder')}
            aria-label={uiText('search.placeholder')}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') submit()
              else if (event.key === 'Escape' && query) { event.preventDefault(); event.stopPropagation(); setQuery('') }
            }}
          />
          {query && <button type="button" className="search-field-action" aria-label={uiText('search.clear')} title={uiText('search.clear')} onClick={() => setQuery('')}><X /></button>}
        </div>
      </div>
      <div className="cn-nav">
        <Row icon={<Home />} label={uiText('nav.home')} route={{ page: 'home' }} active={is({ page: 'home' })} />
        <Row icon={<Film />} label={uiText('nav.movies')} route={{ page: 'browse', media: 'movie' }} active={is({ page: 'browse', media: 'movie' })} />
        <Row icon={<Tv />} label={uiText('nav.series')} route={{ page: 'browse', media: 'tv' }} active={is({ page: 'browse', media: 'tv' })} />
        <Row icon={<Bookmark />} label={uiText('nav.myList')} count={listCount} route={{ page: 'myList' }} active={is({ page: 'myList' })} />
        <Row icon={<Download />} label={uiText('nav.downloads')} count={libraryCount} route={{ page: 'downloads' }} active={is({ page: 'downloads' })} />
        {credential !== 'ok' && credential !== 'checking' && (
          <button type="button" className="cn-nav-note" onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.panel')}</button>
        )}
        {filtered && genres.status === 'ready' && (
          <>
            <div className="cn-nav-section cn-filter-head">
              <span>{uiText('nav.genres')}</span>
              {used && <button type="button" className="cn-filter-clear" onClick={() => store.go({ page: 'browse', media: filtered.media })}>{uiText('nav.clearFilters')}</button>}
            </div>
            <div className="cn-genre-chips" role="group" aria-label={uiText(filtered.media === 'movie' ? 'nav.movieGenres' : 'nav.seriesGenres')}>
              {genres.value[filtered.media].map((genre, _index, all) => {
                const on = picked.some((item) => item.id === genre.id)
                return (
                  <button
                    key={`${filtered.media}${genre.id}`}
                    type="button"
                    className={`cn-genre-chip${on ? ' selected' : ''}`}
                    aria-pressed={on}
                    onClick={(event) => toggleGenre(genre, all, event)}
                    onAuxClick={(event) => { if (event.button === 1) toggleGenre(genre, all, event) }}
                    onPointerEnter={(event) => hover.enter(event, routeFor({ genres: toggled(genre, all) }))}
                    onPointerLeave={hover.leave}
                  >
                    {genre.name}
                  </button>
                )
              })}
            </div>
            <RatingRange value={rating} onCommit={(next) => apply({ rating: next })} onPreview={(next) => { const route = routeFor({ rating: next }); if (route) prefetchRoute(route) }} />
            <div className="cn-nav-section">{uiText('nav.years')}</div>
            <div className="cn-year-row">
              <div className="cn-year-field"><SelectField value={years[0] === null ? 'any' : String(years[0])} options={yearOptions} ariaLabel={uiText('nav.yearFrom')} onChange={(value) => pickYear(0, value)} /></div>
              <span className="cn-year-dash" aria-hidden="true">–</span>
              <div className="cn-year-field"><SelectField value={years[1] === null ? 'any' : String(years[1])} options={yearOptions} ariaLabel={uiText('nav.yearTo')} onChange={(value) => pickYear(1, value)} /></div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
