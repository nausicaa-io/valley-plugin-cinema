import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent } from 'react'
import { React, api } from '../runtime'
import { uiText } from '../localization'
import { MAIN_INSTANCE, sameRoute, type Route } from '../data/navigation'
import { toGenres } from '../model/tmdb'
import type { LocalItem } from '../model/library'
import { isNewTab, useAsync, useStore } from './hooks'
import { routeOf } from './parts'
import { Bookmark, Clapper, Film, Folder, Grid, Home, Question, Search, Settings, Tag, Tv, X } from './icons'

function Row({ icon, label, count, route, active, onClick }: { icon: ReactNode; label: string; count?: number; route?: Route; active: boolean; onClick?: (event: ReactMouseEvent) => void }): ReactElement {
  const store = useStore()
  const open = (event: ReactMouseEvent): void => {
    if (onClick) onClick(event)
    else if (route) store.go(route, { newTab: isNewTab(event) })
  }
  return (
    <button type="button" className={`cn-nav-row${active ? ' selected' : ''}`} onClick={open} onAuxClick={(event) => { if (event.button === 1) open(event) }} title={label}>
      <span className="cn-nav-icon" aria-hidden="true">{icon}</span>
      <span className="cn-nav-label">{label}</span>
      {count !== undefined && <span className="cn-nav-count">{count}</span>}
    </button>
  )
}

function SectionTitle({ children }: { children: ReactNode }): ReactElement {
  return <div className="cn-nav-section">{children}</div>
}

function LocalRow({ item, active }: { item: LocalItem; active: boolean }): ReactElement {
  const store = useStore()
  const match = store.match(item)
  const route: Route = match ? routeOf(match) : { page: 'local', key: item.key }
  const year = match?.year || (item.year ? String(item.year) : '')
  return (
    <Row
      icon={match === null ? <Question /> : item.kind === 'tv' ? <Tv /> : <Film />}
      label={`${match?.title ?? item.title}${year ? ` (${year})` : ''}`}
      count={item.kind === 'tv' ? item.files.length : undefined}
      route={route}
      active={active}
    />
  )
}

/**
 * Cinema's left sidebar: the Catalogue | Library switch, a search field and the
 * places of the chosen side (catalogue pages and genres, or the library's
 * filters and titles). Rows open in the focused Cinema tab; ⌘-click opens a new one.
 */
export function Panel(): ReactElement {
  const store = useStore()
  const mode = store.settings.libraryMode
  const [query, setQuery] = React.useState('')
  const active = api.getState().activePluginTab
  const focused = active?.pluginId === api.pluginId ? active.instanceId ?? MAIN_INSTANCE : store.navigation.lastFocused ?? MAIN_INSTANCE
  const [, refresh] = React.useState(0)
  React.useEffect(() => api.subscribeState(['activePluginTab'], () => refresh((value) => value + 1)), [])
  const current = active?.pluginId === api.pluginId ? store.navigation.route(focused) : null
  const is = (route: Route): boolean => current !== null && sameRoute(current, route)
  const genres = useAsync(mode === 'catalogue' && store.credential === 'ok' ? 'panel-genres' : null, async () => {
    const [movie, tv] = await Promise.all([store.tmdb.get('genre/movie/list'), store.tmdb.get('genre/tv/list')])
    return { movie: toGenres(movie), tv: toGenres(tv) }
  })
  const needle = query.trim().toLowerCase()
  const items = store.library.items.filter((item) => !needle || item.title.toLowerCase().includes(needle) || (store.match(item)?.title.toLowerCase().includes(needle) ?? false))
  const counts = {
    all: store.library.items.length,
    movie: store.library.items.filter((item) => item.kind === 'movie').length,
    tv: store.library.items.filter((item) => item.kind === 'tv').length,
    unmatched: store.library.items.filter((item) => !store.match(item)).length
  }

  const submit = (): void => {
    if (mode === 'catalogue' && query.trim()) store.go({ page: 'search', query: query.trim() })
  }
  const switchMode = (next: 'catalogue' | 'library'): void => {
    store.setMode(next)
    setQuery('')
    if (current?.page === 'home') store.navigation.reset(focused, { page: 'home' })
  }

  return (
    <div className="cn-panel">
      <div className="panel-header cn-panel-header">
        <div className="cn-mode" role="tablist" aria-label={uiText('mode.label')}>
          <button type="button" role="tab" aria-selected={mode === 'catalogue'} className={`cn-mode-btn${mode === 'catalogue' ? ' active' : ''}`} onClick={() => switchMode('catalogue')}><Clapper />{uiText('mode.catalogue')}</button>
          <button type="button" role="tab" aria-selected={mode === 'library'} className={`cn-mode-btn${mode === 'library' ? ' active' : ''}`} onClick={() => switchMode('library')}><Folder />{uiText('mode.library')}</button>
        </div>
        <div className="panel-toolbar cn-panel-tools">
          <button type="button" className="panel-tool-btn" aria-label={uiText('nav.settings')} title={uiText('nav.settings')} onClick={() => api.workspace.openOwnSettings()}><Settings /></button>
        </div>
      </div>
      <div className="search-field-row">
        <div className="search-field">
          <Search className="search-field-icon" />
          <input
            className="search-field-input"
            type="search"
            value={query}
            placeholder={mode === 'catalogue' ? uiText('search.placeholder') : uiText('search.placeholderLibrary')}
            aria-label={mode === 'catalogue' ? uiText('search.placeholder') : uiText('search.placeholderLibrary')}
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
        {mode === 'catalogue' ? (
          <>
            <Row icon={<Home />} label={uiText('nav.home')} route={{ page: 'home' }} active={is({ page: 'home' })} />
            <Row icon={<Film />} label={uiText('nav.movies')} route={{ page: 'browse', media: 'movie' }} active={is({ page: 'browse', media: 'movie' })} />
            <Row icon={<Tv />} label={uiText('nav.series')} route={{ page: 'browse', media: 'tv' }} active={is({ page: 'browse', media: 'tv' })} />
            <Row icon={<Bookmark />} label={uiText('nav.myList')} count={store.state.myList.length} route={{ page: 'myList' }} active={is({ page: 'myList' })} />
            {store.credential !== 'ok' && store.credential !== 'checking' && (
              <button type="button" className="cn-nav-note" onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.panel')}</button>
            )}
            {genres.status === 'ready' && (
              <>
                <SectionTitle>{uiText('nav.movieGenres')}</SectionTitle>
                {genres.value.movie.map((genre) => {
                  const route: Route = { page: 'genre', media: 'movie', genre: genre.id, name: genre.name }
                  return <Row key={`m${genre.id}`} icon={<Tag />} label={genre.name} route={route} active={is(route)} />
                })}
                <SectionTitle>{uiText('nav.seriesGenres')}</SectionTitle>
                {genres.value.tv.map((genre) => {
                  const route: Route = { page: 'genre', media: 'tv', genre: genre.id, name: genre.name }
                  return <Row key={`t${genre.id}`} icon={<Tag />} label={genre.name} route={route} active={is(route)} />
                })}
              </>
            )}
          </>
        ) : (
          <>
            <Row icon={<Home />} label={uiText('nav.home')} route={{ page: 'home' }} active={is({ page: 'home' })} />
            <Row icon={<Grid />} label={uiText('library.all')} count={counts.all} route={{ page: 'library', filter: 'all' }} active={is({ page: 'library', filter: 'all' })} />
            <Row icon={<Film />} label={uiText('library.movie')} count={counts.movie} route={{ page: 'library', filter: 'movie' }} active={is({ page: 'library', filter: 'movie' })} />
            <Row icon={<Tv />} label={uiText('library.tv')} count={counts.tv} route={{ page: 'library', filter: 'tv' }} active={is({ page: 'library', filter: 'tv' })} />
            {counts.unmatched > 0 && <Row icon={<Question />} label={uiText('library.unmatched')} count={counts.unmatched} route={{ page: 'library', filter: 'unmatched' }} active={is({ page: 'library', filter: 'unmatched' })} />}
            <Row icon={<Bookmark />} label={uiText('nav.myList')} count={store.state.myList.length} route={{ page: 'myList' }} active={is({ page: 'myList' })} />
            <SectionTitle>{uiText('library.titles')}</SectionTitle>
            {items.map((item) => {
              const match = store.match(item)
              const route: Route = match ? routeOf(match) : { page: 'local', key: item.key }
              return <LocalRow key={item.key} item={item} active={is(route)} />
            })}
            {!items.length && <div className="cn-nav-empty">{store.indexStatus === 'loading' ? uiText('library.loading') : needle ? uiText('search.none') : uiText('library.emptyTitle')}</div>}
          </>
        )}
      </div>
    </div>
  )
}
