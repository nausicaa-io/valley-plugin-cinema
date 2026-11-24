import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent } from 'react'
import { React, api } from '../runtime'
import { uiText } from '../localization'
import { MAIN_INSTANCE, sameRoute, type Route } from '../data/navigation'
import { toGenres } from '../model/tmdb'
import { isNewTab, useAsync, useStore } from './hooks'
import { Bookmark, Download, Film, Home, Search, Tag, Tv, X } from './icons'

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

/**
 * Cinema's left sidebar: the plugin name with the open-page button, a search
 * field and the places: Home, Films, Series, My list, Downloads (the library
 * folder) and the genres. Rows open in the focused Cinema tab; ⌘-click opens a new one.
 */
export function Panel(): ReactElement {
  const store = useStore()
  const [query, setQuery] = React.useState('')
  const active = api.getState().activePluginTab
  const focused = active?.pluginId === api.pluginId ? active.instanceId ?? MAIN_INSTANCE : store.navigation.lastFocused ?? MAIN_INSTANCE
  const [, refresh] = React.useState(0)
  React.useEffect(() => api.subscribeState(['activePluginTab'], () => refresh((value) => value + 1)), [])
  const current = active?.pluginId === api.pluginId ? store.navigation.route(focused) : null
  const is = (route: Route): boolean => current !== null && sameRoute(current, route)
  const genres = useAsync(store.credential === 'ok' ? 'panel-genres' : null, async () => {
    const [movie, tv] = await Promise.all([store.tmdb.get('genre/movie/list'), store.tmdb.get('genre/tv/list')])
    return { movie: toGenres(movie), tv: toGenres(tv) }
  })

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
        <Row icon={<Bookmark />} label={uiText('nav.myList')} count={store.state.myList.length} route={{ page: 'myList' }} active={is({ page: 'myList' })} />
        <Row icon={<Download />} label={uiText('nav.downloads')} count={store.library.items.length} route={{ page: 'downloads' }} active={is({ page: 'downloads' })} />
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
      </div>
    </div>
  )
}
