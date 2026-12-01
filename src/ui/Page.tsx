import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent } from 'react'
import type { MainWorkspaceViewProps } from '@valley/plugin-sdk'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { MAIN_INSTANCE, type Route } from '../data/navigation'
import { toGenres, type Media, type TitleCard } from '../model/tmdb'
import type { LocalItem } from '../model/library'
import { currentStore, type CinemaStore } from '../data/store'
import { isNewTab, lazyMemo, sameList, useAsync, usePagedTmdb, useStoreValue, useTmdbPage, type PageSource } from './hooks'
import { Attribution, Button, Empty, Grid, Hero, HeroSkeleton, ListButton, LoadingCards, SkeletonLine, LocalCard, PosterCard, Rating, Shelf, playFile, routeOf } from './parts'
import { BROWSE_SHELVES, HOME_SHELVES, discoverSource, genreSource, shelfById, type ShelfDefinition } from './shelves'
import { TitlePage } from './TitlePage'
import { LocalPage } from './LocalPage'
import { PersonPage } from './PersonPage'
import { EpisodePage } from './EpisodePage'
import { TrailerOverlay } from './Trailer'
import { episodeCode } from './format'
import { Bookmark, Clapper, Download, Film, Folder, Home, Play, Plus, Search, Settings, Tv, User, X } from './icons'
import { AddDownloadDialog } from './Downloads'

const SEARCH_DELAY_MS = 300

const errorText = (code: string): string => (code === 'UNAUTHORIZED' || code === 'NOT_FOUND' || code === 'NO_CREDENTIAL' ? uiText(`error.${code}`) : uiText('error.generic'))

const halfPoint = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(1))

/** A filtered page's name: its genres (or Films / Series), then ★ low–high and the years, when used. */
function discoverTitle(route: Extract<Route, { page: 'genre' }>): string {
  const parts = route.genres.length ? [route.genres.map((genre) => genre.name).join(' · ')] : [route.media === 'tv' ? uiText('nav.series') : uiText('nav.movies')]
  if (route.rating) parts.push(`★ ${halfPoint(route.rating[0])}–${halfPoint(route.rating[1])}`)
  if (route.years) parts.push(`${route.years[0] ?? ''}–${route.years[1] ?? ''}`)
  return parts.join(' · ')
}

/** Title and icon of a route, for the header and the tab. */
function routeLabel(route: Route): { title: string; icon: ReactNode } {
  switch (route.page) {
    case 'home': return { title: uiText('plugin.name'), icon: <Clapper /> }
    case 'browse': return route.media === 'tv' ? { title: uiText('nav.series'), icon: <Tv /> } : { title: uiText('nav.movies'), icon: <Film /> }
    case 'genre': return { title: discoverTitle(route), icon: null }
    case 'shelf': return { title: uiText(shelfById(route.shelf)?.label ?? 'plugin.name'), icon: <Clapper /> }
    case 'search': return { title: route.query ? uiText('search.resultsFor', { query: route.query }) : uiText('search.title'), icon: <Search /> }
    case 'myList': return { title: uiText('nav.myList'), icon: <Bookmark /> }
    case 'downloads': return { title: uiText('nav.downloads'), icon: <Download /> }
    case 'library': return { title: uiText(`library.${route.filter}`), icon: <Folder /> }
    case 'local': return { title: uiText('nav.downloads'), icon: <Download /> }
    case 'title': return { title: '', icon: route.media === 'tv' ? <Tv /> : <Film /> }
    case 'person': return { title: '', icon: <User /> }
    case 'episode': return { title: '', icon: <Tv /> }
  }
}

function PageHeader({ title, icon, onHome, onAdd, query, onQuery, placeholder }: {
  title: string
  icon: ReactNode
  onHome: (event: ReactMouseEvent) => void
  onAdd: () => void
  query: string
  onQuery: (value: string) => void
  placeholder: string
}): ReactElement {
  const [open, setOpen] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const searching = open || query.length > 0
  React.useEffect(() => { if (open) input.current?.focus() }, [open])
  React.useEffect(() => {
    const doc = input.current?.ownerDocument ?? document
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setOpen(true)
        input.current?.focus()
      }
    }
    doc.addEventListener('keydown', onKey)
    return () => doc.removeEventListener('keydown', onKey)
  }, [])
  const close = (): void => { onQuery(''); setOpen(false) }
  return (
    <nav className={`cn-header${searching ? ' searching' : ''}`} aria-label={uiText('plugin.name')}>
      <button type="button" className="cn-header-btn cn-header-home" title={uiText('nav.home')} aria-label={uiText('nav.home')} onClick={onHome} onAuxClick={(event) => { if (event.button === 1) onHome(event) }}>
        <Home />
      </button>
      {searching ? (
        <div className="cn-header-search search-field">
          <Search className="search-field-icon" />
          <input
            ref={input}
            className="search-field-input"
            value={query}
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={(event) => onQuery(event.target.value)}
            onBlur={() => { if (!query) setOpen(false) }}
            onKeyDown={(event) => { if (event.key === 'Escape') close() }}
          />
        </div>
      ) : (
        <div className="cn-header-title" title={title}>
          {icon && <span className="cn-header-icon" aria-hidden="true">{icon}</span>}
          <span className="cn-header-text">{title}</span>
        </div>
      )}
      {/* One button in one place (30 Nov): the search glyph opens the field, the same button closes it as ×. */}
      {searching ? (
        <button type="button" className="cn-header-btn cn-header-search-btn" title={uiText('search.clear')} aria-label={uiText('search.clear')} onMouseDown={(event) => event.preventDefault()} onClick={close}>
          <X />
        </button>
      ) : (
        <>
          {/* + beside search (1 Dec): add downloaded film files to a film. */}
          <button type="button" className="cn-header-btn cn-header-add-btn" title={uiText('downloads.title')} aria-label={uiText('downloads.title')} onClick={onAdd}>
            <Plus />
          </button>
          <button type="button" className="cn-header-btn cn-header-search-btn" title={placeholder} aria-label={placeholder} onClick={() => setOpen(true)}>
            <Search />
          </button>
        </>
      )}
    </nav>
  )
}

/** A shelf of one TMDB list; links to the whole list. */
function TmdbShelf({ definition, source, title, onMore }: { definition?: ShelfDefinition; source: PageSource; title: string; onMore?: (event: ReactMouseEvent) => void }): ReactElement | null {
  const page = useTmdbPage(source)
  if (page.status === 'error') return null
  if (page.status === 'ready' && !page.value.results.length) return null
  return (
    <Shelf title={title} onMore={onMore}>
      {page.status === 'loading' ? <LoadingCards /> : page.value.results.map((card) => <PosterCard key={`${card.media}:${card.id}`} title={card} />)}
    </Shelf>
  )
}

/** The banner's title: `undefined` while its list loads (the banner's shape is drawn then), `null` when there is none. */
function useHeroCard(source: PageSource | null): TitleCard | null | undefined {
  const page = useTmdbPage(source)
  if (page.status === 'loading') return undefined
  if (page.status !== 'ready') return null
  return page.value.results.find((card) => card.backdrop && card.overview) ?? page.value.results[0] ?? null
}

function PageHero({ card }: { card: TitleCard | null | undefined }): ReactElement | null {
  if (card === undefined) return <HeroSkeleton />
  return card ? <CardHero card={card} /> : null
}

function CardHero({ card }: { card: TitleCard }): ReactElement {
  const store = currentStore()
  const local = useStoreValue((value) => value.localFor(card.media, card.id))
  return (
    <Hero
      backdrop={card.backdrop}
      title={card.title}
      kind={card.media}
      overview={card.overview}
      facts={<>{card.year && <span>{card.year}</span>}<Rating value={card.rating} />{local && <span className="cn-pill">{uiText('title.inLibrary')}</span>}</>}
      actions={(
        <>
          {local?.files[0] && <Button primary icon={<Play />} onClick={(event) => playFile(local.files[0], event)}>{uiText('title.play')}</Button>}
          <Button primary={!local} onClick={(event) => store.go(routeOf(card), { newTab: isNewTab(event) })}>{uiText('title.moreInfo')}</Button>
          <ListButton title={card} />
        </>
      )}
    />
  )
}

function NeedsCredential(): ReactElement {
  const store = currentStore()
  const credential = useStoreValue((value) => value.credential)
  if (credential === 'checking') return <><HeroSkeleton /><div className="cn-body"><LoadingShelves /></div></>
  return (
    <div className="cn-body">
      <Empty
        title={uiText('credential.title')}
        action={(
          <div className="cn-empty-actions">
            <Button primary icon={<Settings />} onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.open')}</Button>
            <Button icon={<Download />} onClick={(event) => store.go({ page: 'downloads' }, { newTab: isNewTab(event) })}>{uiText('credential.library')}</Button>
          </div>
        )}
      >
        {credential === 'unreadable' ? uiText('credential.unreadable') : uiText('credential.description')}
      </Empty>
    </div>
  )
}

function LoadingShelves(): ReactElement {
  return <>{[0, 1, 2].map((index) => <Shelf key={index} title=" "><LoadingCards /></Shelf>)}</>
}

const HOME_HERO: PageSource = { path: 'trending/all/week' }

function CatalogueHome(): ReactElement {
  const store = currentStore()
  const [region, myList, library, matches] = useStoreValue((value) => [value.settings.region, value.state.myList, value.library, value.state.matches] as const, sameList)
  const hero = useHeroCard(HOME_HERO)
  const recentMatched = React.useMemo(() => library.items.filter((item) => matches[item.key]).sort((a, b) => b.addedAt - a.addedAt).slice(0, 20), [library, matches])
  return (
    <>
      <PageHero card={hero} />
      <div className="cn-body">
        {myList.length > 0 && (
          <Shelf title={uiText('nav.myList')} onMore={(event) => store.go({ page: 'myList' }, { newTab: isNewTab(event) })}>
            {myList.slice(0, 20).map((entry) => <PosterCard key={`${entry.media}:${entry.id}`} title={entry} />)}
          </Shelf>
        )}
        {recentMatched.length > 0 && (
          <Shelf title={uiText('shelf.fromLibrary')} onMore={(event) => store.go({ page: 'downloads' }, { newTab: isNewTab(event) })}>
            {recentMatched.map((item) => <LocalCard key={item.key} item={item} />)}
          </Shelf>
        )}
        {HOME_SHELVES.map((shelf) => (
          <TmdbShelf key={shelf.id} definition={shelf} source={shelf.source(region)} title={uiText(shelf.label)} onMore={(event) => store.go({ page: 'shelf', shelf: shelf.id }, { newTab: isNewTab(event) })} />
        ))}
        <Attribution />
      </div>
    </>
  )
}

function BrowsePage({ media }: { media: Media }): ReactElement {
  const store = currentStore()
  const [region, credential] = useStoreValue((value) => [value.settings.region, value.credential] as const, sameList)
  const shelves = BROWSE_SHELVES[media]
  const heroSource = React.useMemo(() => shelves[0].source(region), [shelves, region])
  const hero = useHeroCard(heroSource)
  const genres = useAsync(credential === 'ok' ? `genres:${media}` : null, async () => toGenres(await store.tmdb.get(`genre/${media}/list`)), () => {
    const raw = store.tmdb.peek(`genre/${media}/list`)
    return raw === undefined ? undefined : toGenres(raw)
  })
  return (
    <>
      <PageHero card={hero} />
      <div className="cn-body">
        {genres.status === 'loading' && <div className="cn-chips" aria-hidden="true">{[64, 88, 72, 96, 60, 80].map((width, index) => <SkeletonLine key={index} width={width} height={26} />)}</div>}
        {genres.status === 'ready' && (
          <div className="cn-chips" role="list" aria-label={uiText('nav.genres')}>
            {genres.value.map((genre) => (
              <button key={genre.id} type="button" role="listitem" className="cn-chip" onClick={(event) => store.go({ page: 'genre', media, genres: [genre] }, { newTab: isNewTab(event) })}>{genre.name}</button>
            ))}
          </div>
        )}
        {shelves.map((shelf) => (
          <TmdbShelf key={shelf.id} definition={shelf} source={shelf.source(region)} title={uiText(shelf.label)} onMore={(event) => store.go({ page: 'shelf', shelf: shelf.id }, { newTab: isNewTab(event) })} />
        ))}
        {genres.status === 'ready' && genres.value.slice(0, 10).map((genre) => (
          <TmdbShelf key={genre.id} source={genreSource(media, genre.id, region)} title={genre.name} onMore={(event) => store.go({ page: 'genre', media, genres: [genre] }, { newTab: isNewTab(event) })} />
        ))}
        <Attribution />
      </div>
    </>
  )
}

function PagedGrid({ source, title }: { source: PageSource; title?: string }): ReactElement {
  const paged = usePagedTmdb(source)
  return (
    <div className="cn-body">
      {title && <h2 className="cn-section-title">{title}</h2>}
      {paged.error && !paged.cards.length ? <Empty title={uiText('error.title')}>{errorText(paged.error)}</Empty> : paged.loaded && !paged.cards.length ? (
        // A list with no titles says so (30 Nov) instead of drawing loading cards forever.
        <Empty title={uiText('grid.none')}>{uiText('grid.noneDescription')}</Empty>
      ) : (
        <Grid>{paged.cards.length ? paged.cards.map((card) => <PosterCard key={`${card.media}:${card.id}`} title={card} />) : <LoadingCards count={12} />}</Grid>
      )}
      {paged.more && <div className="cn-more"><Button onClick={paged.more}>{uiText('grid.more')}</Button></div>}
      {paged.loading && paged.cards.length > 0 && <div className="cn-more"><api.ui.ContentLoader compact label={uiText('grid.loading')} /></div>}
      <Attribution />
    </div>
  )
}

function MyListPage(): ReactElement {
  const list = useStoreValue((value) => value.state.myList)
  return (
    <div className="cn-body">
      {list.length ? <Grid>{list.map((entry) => <PosterCard key={`${entry.media}:${entry.id}`} title={entry} />)}</Grid> : <Empty title={uiText('myList.empty')}>{uiText('myList.emptyDescription')}</Empty>}
    </div>
  )
}

function filterItems(items: readonly LocalItem[], filter: 'all' | 'movie' | 'tv' | 'unmatched', store: CinemaStore): LocalItem[] {
  if (filter === 'all') return [...items]
  if (filter === 'unmatched') return items.filter((item) => !store.match(item))
  return items.filter((item) => item.kind === filter)
}

function LibraryHome(): ReactElement {
  const store = currentStore()
  const [library, , myList, credential] = useStoreValue((value) => [value.library, value.state.matches, value.state.myList, value.credential] as const, sameList)
  const { items } = library
  if (!items.length) return <div className="cn-body"><LibraryEmpty /></div>
  const recent = [...items].sort((a, b) => b.addedAt - a.addedAt)
  const heroItem = recent.find((item) => store.match(item)?.backdrop) ?? recent[0]
  const heroMatch = store.match(heroItem)
  const movies = items.filter((item) => item.kind === 'movie')
  const series = items.filter((item) => item.kind === 'tv')
  const unmatched = items.filter((item) => !store.match(item))
  const go = (filter: 'all' | 'movie' | 'tv' | 'unmatched') => (event: ReactMouseEvent): void => store.go({ page: 'library', filter }, { newTab: isNewTab(event) })
  return (
    <>
      <Hero
        backdrop={heroMatch?.backdrop ?? null}
        localArt={heroItem.poster}
        title={heroMatch?.title ?? heroItem.title}
        kind={heroItem.kind}
        facts={<>{(heroMatch?.year || heroItem.year) && <span>{heroMatch?.year || heroItem.year}</span>}{heroItem.kind === 'tv' && <span>{plural('local.episodes', heroItem.files.length)}</span>}<span className="cn-pill">{uiText('library.recentlyAdded')}</span></>}
        actions={(
          <>
            <Button primary icon={<Play />} onClick={(event) => playFile(heroItem.files[0], event)}>{uiText('title.play')}</Button>
            <Button onClick={(event) => store.go(heroMatch ? routeOf(heroMatch) : { page: 'local', key: heroItem.key }, { newTab: isNewTab(event) })}>{uiText('title.moreInfo')}</Button>
          </>
        )}
      />
      <div className="cn-body">
        <Shelf title={uiText('library.recentlyAdded')} onMore={go('all')}>{recent.slice(0, 20).map((item) => <LocalCard key={item.key} item={item} />)}</Shelf>
        <Shelf title={uiText('library.movie')} onMore={go('movie')} empty={!movies.length}>{movies.map((item) => <LocalCard key={item.key} item={item} />)}</Shelf>
        <Shelf title={uiText('library.tv')} onMore={go('tv')} empty={!series.length}>{series.map((item) => <LocalCard key={item.key} item={item} />)}</Shelf>
        <Shelf title={uiText('library.unmatched')} onMore={go('unmatched')} empty={!unmatched.length}>{unmatched.map((item) => <LocalCard key={item.key} item={item} />)}</Shelf>
        {myList.length > 0 && (
          <Shelf title={uiText('nav.myList')} onMore={(event) => store.go({ page: 'myList' }, { newTab: isNewTab(event) })}>
            {myList.slice(0, 20).map((entry) => <PosterCard key={`${entry.media}:${entry.id}`} title={entry} />)}
          </Shelf>
        )}
        {credential === 'ok' && <Attribution />}
      </div>
    </>
  )
}

function LibraryEmpty(): ReactElement {
  const [libraryPath, indexStatus] = useStoreValue((value) => [value.settings.libraryPath, value.indexStatus] as const, sameList)
  const folder = libraryPath.trim()
  if (indexStatus === 'loading') return <api.ui.ContentLoader label={uiText('library.loading')} />
  return (
    <Empty title={folder ? uiText('library.emptyTitle') : uiText('library.noFolder')} action={<Button icon={<Settings />} onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.open')}</Button>}>
      {folder ? uiText('library.emptyDescription', { folder }) : uiText('library.noFolderDescription')}
    </Empty>
  )
}

function LibraryPage({ filter }: { filter: 'all' | 'movie' | 'tv' | 'unmatched' }): ReactElement {
  const store = currentStore()
  const [library, matches] = useStoreValue((value) => [value.library, value.state.matches] as const, sameList)
  const items = React.useMemo(() => filterItems(library.items, filter, store), [library, matches, filter])
  return (
    <div className="cn-body">
      {items.length ? <Grid>{items.map((item) => <LocalCard key={item.key} item={item} />)}</Grid> : <LibraryEmpty />}
    </div>
  )
}

function SearchPage({ query }: { query: string }): ReactElement {
  const [library, matches, credential, includeAdult] = useStoreValue((value) => [value.library, value.state.matches, value.credential, value.settings.includeAdult] as const, sameList)
  const needle = query.trim().toLowerCase()
  const local = React.useMemo(() => (needle
    ? library.items.filter((item) => item.title.toLowerCase().includes(needle) || (matches[item.key]?.title.toLowerCase().includes(needle) ?? false))
    : []), [library, matches, needle])
  const source = React.useMemo<PageSource | null>(() => (needle && credential === 'ok' ? { path: 'search/multi', query: { query: query.trim(), include_adult: includeAdult } } : null), [needle, credential, query, includeAdult])
  const remote = usePagedTmdb(source)
  const cards = remote.cards.filter((card) => card.media === 'movie' || card.media === 'tv')
  if (!needle) return <div className="cn-body"><Empty title={uiText('search.title')}>{uiText('search.hint')}</Empty></div>
  return (
    <div className="cn-body">
      {local.length > 0 && <Shelf title={uiText('search.inLibrary')}>{local.map((item) => <LocalCard key={item.key} item={item} />)}</Shelf>}
      {credential === 'ok' && (
        <>
          <h2 className="cn-section-title">{uiText('search.catalogue')}</h2>
          {cards.length ? <Grid>{cards.map((card) => <PosterCard key={`${card.media}:${card.id}`} title={card} />)}</Grid> : remote.loading ? <Grid><LoadingCards count={12} /></Grid> : <p className="cn-muted">{uiText('search.none')}</p>}
          {remote.more && <div className="cn-more"><Button onClick={remote.more}>{uiText('grid.more')}</Button></div>}
          <Attribution />
        </>
      )}
      {!local.length && credential !== 'ok' && <p className="cn-muted">{uiText('search.none')}</p>}
    </div>
  )
}

/** The route's page; it redraws only when its own route, the key state or the region changes. */
const RouteView = lazyMemo(function RouteView({ route, instanceId, onTitle }: { route: Route; instanceId: string; onTitle: (title: string) => void }): ReactElement {
  const [credential, region] = useStoreValue((value) => [value.credential, value.settings.region] as const, sameList)
  const catalogue = route.page === 'browse' || route.page === 'genre' || route.page === 'shelf' || route.page === 'home'
  const gridSource = React.useMemo(() => (route.page === 'genre' ? discoverSource(route, region) : route.page === 'shelf' ? shelfById(route.shelf)?.source(region) ?? null : null), [route, region])
  if (catalogue && credential !== 'ok') return <NeedsCredential />
  switch (route.page) {
    case 'home': return <CatalogueHome />
    case 'browse': return <BrowsePage media={route.media} />
    case 'genre': return <PagedGrid source={gridSource!} />
    case 'shelf': return gridSource ? <PagedGrid source={gridSource} /> : <CatalogueHome />
    case 'search': return <SearchPage query={route.query} />
    case 'myList': return <MyListPage />
    case 'downloads': return <LibraryHome />
    case 'library': return <LibraryPage filter={route.filter} />
    case 'local': return <LocalPage itemKey={route.key} instanceId={instanceId} />
    case 'title': return <TitlePage media={route.media} id={route.id} onTitle={onTitle} />
    case 'person': return <PersonPage id={route.id} onTitle={onTitle} />
    case 'episode': return <EpisodePage showId={route.id} season={route.season} episode={route.episode} onTitle={onTitle} />
  }
})

/** A name for a title page before (or without) its TMDB answer: the library match or the watchlist entry. */
function knownTitle(store: CinemaStore, route: Route): string {
  if (route.page !== 'title' && route.page !== 'episode') return ''
  const media = route.page === 'title' ? route.media : 'tv'
  const local = store.localFor(media, route.id)
  const name = (local && store.match(local)?.title) || store.state.myList.find((entry) => entry.media === media && entry.id === route.id)?.title || ''
  if (route.page === 'episode') return `${name ? `${name} · ` : ''}${episodeCode(route.season, route.episode)}`
  return name || (media === 'tv' ? uiText('media.tv') : uiText('media.movie'))
}

/** The Cinema page in a main workspace tab: one header row, then the route's page. */
export function Page({ instanceId: rawInstance, navigation }: MainWorkspaceViewProps): ReactElement {
  const store = currentStore()
  const instanceId = rawInstance ?? MAIN_INSTANCE
  // The page header needs its route, history and a known name for title pages; nothing else redraws it (30 Nov).
  const [route, canGoBack, canGoForward, known, credential] = useStoreValue((value) => {
    const current = value.navigation.route(instanceId)
    const name = current.page === 'title' || current.page === 'episode' ? knownTitle(value, current) : current.page === 'local' ? value.library.byKey.get(current.key)?.title ?? null : null
    return [current, value.navigation.canGoBack(instanceId), value.navigation.canGoForward(instanceId), name, value.credential] as const
  }, sameList)
  const [detailTitle, setDetailTitle] = React.useState('')
  const [adding, setAdding] = React.useState(false)
  const [query, setQuery] = React.useState(route.page === 'search' ? route.query : '')
  const scroller = React.useRef<HTMLDivElement>(null)
  const routeKey = React.useMemo(() => JSON.stringify(route), [route])
  const label = routeLabel(route)
  const title = route.page === 'title' || route.page === 'person' || route.page === 'episode' ? detailTitle || (known ?? '') : route.page === 'local' ? known ?? label.title : label.title

  React.useEffect(() => { store.navigation.focus(instanceId) })
  React.useEffect(() => {
    navigation.setController({
      canGoBack,
      canGoForward,
      goBack: () => { store.navigation.back(instanceId) },
      goForward: () => { store.navigation.forward(instanceId) }
    })
  }, [canGoBack, canGoForward, instanceId])
  React.useEffect(() => () => navigation.setController(null), [])
  React.useEffect(() => {
    if (!title) return
    api.workspace.setMainTabTitle(title, rawInstance)
    store.setTabTitle(instanceId, title)
  }, [title, rawInstance])
  React.useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
    setDetailTitle('')
    store.closeTrailer()
    if (route.page !== 'search') setQuery('')
  }, [routeKey])

  // Typing searches after a short pause; one history stop for the whole query.
  React.useEffect(() => {
    if (!query.trim()) {
      if (route.page === 'search') store.navigation.back(instanceId)
      return
    }
    const timer = setTimeout(() => {
      const next: Route = { page: 'search', query: query.trim() }
      if (route.page === 'search') store.navigation.replace(instanceId, next)
      else store.navigation.push(instanceId, next)
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [query])

  const home = (event: ReactMouseEvent): void => store.go({ page: 'home' }, { newTab: isNewTab(event), instanceId })
  return (
    <div className="cn-page">
      <PageHeader
        title={title}
        icon={label.icon}
        onHome={home}
        onAdd={() => setAdding(true)}
        query={query}
        onQuery={setQuery}
        placeholder={credential === 'ok' ? uiText('search.placeholder') : uiText('search.placeholderLibrary')}
      />
      <div className="cn-scroll" ref={scroller}>
        <RouteView key={routeKey} route={route} instanceId={instanceId} onTitle={setDetailTitle} />
      </div>
      <TrailerOverlay instanceId={instanceId} />
      {adding && <AddDownloadDialog instanceId={instanceId} onClose={() => setAdding(false)} />}
    </div>
  )
}

