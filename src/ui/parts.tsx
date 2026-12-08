import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent } from 'react'
import type { UiMenuItem } from '@valley/plugin-sdk'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { useImageState } from '../data/images'
import { currentStore } from '../data/store'
import { useHoverPrefetch } from '../data/prefetch'
import type { Route } from '../data/navigation'
import type { LocalFile, LocalItem } from '../model/library'
import type { SavedTitle } from '../model/state'
import type { TitleCard } from '../model/tmdb'
import { isNewTab, lazyMemo, useStoreValue } from './hooks'
import { Bookmark, Check, ChevronLeft, ChevronRight, External, Film, Play, Plus, Question, Star, Tv } from './icons'

export type CardTitle = TitleCard | SavedTitle

export const routeOf = (title: { media: TitleCard['media']; id: number }): Route => ({ page: 'title', media: title.media, id: title.id })

export function playFile(file: LocalFile, event?: { metaKey: boolean; ctrlKey: boolean }): void {
  api.workspace.openFile(file.path, undefined, event && isNewTab(event) ? { newTab: true } : undefined)
}

export function fileLabel(file: LocalFile): string {
  if (file.season !== null && file.episode !== null) {
    const code = `S${String(file.season).padStart(2, '0')}E${String(file.episode).padStart(2, '0')}`
    return file.name ? `${code} · ${file.name}` : code
  }
  return file.path.slice(file.path.lastIndexOf('/') + 1)
}

/** A sized stand-in drawn while an image loads or when a title has none: its initial on a quiet surface. */
function Placeholder({ title, kind }: { title: string; kind: 'movie' | 'tv' }): ReactElement {
  const Icon = kind === 'tv' ? Tv : Film
  return (
    <span className="cn-placeholder" aria-hidden="true">
      <Icon />
      <span>{title}</span>
    </span>
  )
}

function Art({ url, pending = false, title, kind }: { url: string | null; pending?: boolean; title: string; kind: 'movie' | 'tv' }): ReactElement {
  if (url) return <img className="cn-art" src={url} alt="" draggable={false} decoding="async" />
  return pending ? <span className="cn-pending" aria-hidden="true" /> : <Placeholder title={title} kind={kind} />
}

/** A round portrait: a quiet circle while it loads, the initial only when there is no photo (30 Nov). */
export function PersonArt({ profile, name }: { profile: string | null; name: string }): ReactElement {
  const { url, pending, ref } = useImageState({ tmdb: profile, size: 'w185' }, { lazy: true })
  return (
    <span ref={ref} className={`cn-person-art${pending ? ' cn-pending' : ''}`}>
      {url ? <img src={url} alt="" draggable={false} decoding="async" /> : pending ? null : <span>{name.slice(0, 1)}</span>}
    </span>
  )
}

/** Grey bars standing in for text while a page loads. */
export function SkeletonLine({ width, height = 12 }: { width: number | string; height?: number }): ReactElement {
  return <span className="cn-skel" style={{ width, height }} aria-hidden="true" />
}

/** The banner's shape while a title's details load, so nothing moves when they arrive. */
export function HeroSkeleton(): ReactElement {
  return (
    <section className="cn-hero cn-hero-skeleton" aria-busy="true">
      <span className="cn-hero-art cn-pending" aria-hidden="true" />
      <div className="cn-hero-shade" aria-hidden="true" />
      <div className="cn-hero-body">
        <SkeletonLine width={70} height={11} />
        <SkeletonLine width="min(340px, 70%)" height={34} />
        <SkeletonLine width={180} height={12} />
        <SkeletonLine width="min(560px, 100%)" height={12} />
        <SkeletonLine width="min(500px, 92%)" height={12} />
        <span className="cn-hero-actions"><SkeletonLine width={96} height={32} /><SkeletonLine width={96} height={32} /></span>
      </div>
    </section>
  )
}

export function Rating({ value }: { value: number }): ReactElement | null {
  if (!value) return null
  return <span className="cn-rating" title={uiText('title.rating')}><Star />{value.toFixed(1)}</span>
}

async function openTitleMenu(event: ReactMouseEvent, title: CardTitle, local: LocalItem | undefined): Promise<void> {
  event.preventDefault()
  const store = currentStore()
  const listed = store.isListed(title)
  const items: UiMenuItem[] = [
    { id: 'open', label: uiText('menu.open'), icon: <External />, onSelect: ({ newTab }) => store.go(routeOf(title), { newTab }) },
    { id: 'tab', label: uiText('menu.openNewTab'), icon: <Plus />, onSelect: () => store.go(routeOf(title), { newTab: true }) }
  ]
  if (local?.files[0]) items.push({ id: 'play', label: uiText('title.play'), icon: <Play />, onSelect: ({ newTab }) => api.workspace.openFile(local.files[0].path, undefined, newTab ? { newTab } : undefined) })
  items.push({ type: 'separator' })
  items.push({ id: 'list', label: listed ? uiText('menu.removeFromList') : uiText('menu.addToList'), icon: listed ? <Check /> : <Bookmark />, onSelect: () => store.toggleListed(title) })
  await api.ui.openMenu(items, { x: event.clientX, y: event.clientY })
}

/**
 * A poster card: art, then a quiet title and year below. It redraws only when
 * its own title, library file or list mark changes (30 Nov), and its art loads
 * when it nears the viewport.
 */
export const PosterCard = lazyMemo(function PosterCard({ title, wide = false, subtitle }: { title: CardTitle; wide?: boolean; subtitle?: string }): ReactElement {
  const store = currentStore()
  const local = useStoreValue((value) => value.localFor(title.media, title.id))
  const listed = useStoreValue((value) => value.isListed(title))
  const { url, pending, ref } = useImageState(wide ? { tmdb: title.backdrop ?? title.poster, size: 'w780' } : { tmdb: title.poster, size: 'w342' }, { lazy: true })
  const hover = useHoverPrefetch()
  const open = (event: ReactMouseEvent): void => store.go(routeOf(title), { newTab: isNewTab(event) })
  return (
    <button
      type="button"
      className={`cn-card${wide ? ' cn-card-wide' : ''}`}
      onClick={open}
      onAuxClick={(event) => { if (event.button === 1) open(event) }}
      onPointerEnter={(event) => hover.enter(event, routeOf(title), { backdrop: title.backdrop })}
      onPointerLeave={hover.leave}
      onContextMenu={(event) => void openTitleMenu(event, title, local)}
      title={title.title}
    >
      <span className="cn-card-art" ref={ref}>
        <Art url={url} pending={pending} title={title.title} kind={title.media} />
        {(local || listed) && (
          <span className="cn-card-marks">
            {local && <span className="cn-mark" title={uiText('title.inLibrary')}><Folder /></span>}
            {listed && <span className="cn-mark" title={uiText('title.inList')}><Bookmark /></span>}
          </span>
        )}
      </span>
      <span className="cn-card-title">{title.title}</span>
      <span className="cn-card-sub" title={subtitle}>{subtitle ?? [title.year, title.media === 'tv' ? uiText('media.tv') : uiText('media.movie')].filter(Boolean).join(' · ')}</span>
    </button>
  )
})

function Folder(): ReactElement {
  return (
    <svg width="1em" height="1em" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9l-.8-1.2A2 2 0 0 0 7.9 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" />
    </svg>
  )
}

/** A card for a library title: its TMDB art when identified, else a poster beside the files, else its name. */
export const LocalCard = lazyMemo(function LocalCard({ item }: { item: LocalItem }): ReactElement {
  const store = currentStore()
  const match = useStoreValue((value) => value.match(item))
  const remote = useImageState(match ? { tmdb: match.poster, size: 'w342' } : null, { lazy: true })
  const own = useImageState(!match?.poster ? { local: item.poster } : null, { lazy: true })
  const remoteRef = remote.ref
  const ownRef = own.ref
  const artRef = React.useCallback((element: Element | null) => { remoteRef(element); ownRef(element) }, [remoteRef, ownRef])
  const url = remote.url ?? own.url
  const pending = remote.pending || own.pending
  const route: Route = match ? routeOf(match) : { page: 'local', key: item.key }
  const open = (event: ReactMouseEvent): void => store.go(route, { newTab: isNewTab(event) })
  const menu = async (event: ReactMouseEvent): Promise<void> => {
    event.preventDefault()
    const items: UiMenuItem[] = [
      { id: 'open', label: uiText('menu.open'), icon: <External />, onSelect: ({ newTab }) => store.go(route, { newTab }) },
      { id: 'play', label: uiText('title.play'), icon: <Play />, onSelect: ({ newTab }) => api.workspace.openFile(item.files[0].path, undefined, newTab ? { newTab } : undefined) },
      { type: 'separator' },
      { id: 'identify', label: uiText('local.identify'), icon: <Question />, onSelect: () => store.go({ page: 'local', key: item.key }) },
      { id: 'reveal', label: uiText('menu.revealInFiles'), icon: <Folder />, onSelect: () => api.workspace.revealInFiles(item.files[0].path) }
    ]
    await api.ui.openMenu(items, { x: event.clientX, y: event.clientY })
  }
  const episodes = item.kind === 'tv' ? plural('local.episodes', item.files.length) : ''
  return (
    <button type="button" className="cn-card" onClick={open} onAuxClick={(event) => { if (event.button === 1) open(event) }} onContextMenu={(event) => void menu(event)} title={match?.title ?? item.title}>
      <span className="cn-card-art" ref={artRef}>
        <Art url={url} pending={pending} title={match?.title ?? item.title} kind={item.kind} />
        {match === null && <span className="cn-card-marks"><span className="cn-mark" title={uiText('local.unmatched')}><Question /></span></span>}
      </span>
      <span className="cn-card-title">{match?.title ?? item.title}</span>
      <span className="cn-card-sub">{[match?.year || (item.year ? String(item.year) : ''), episodes || uiText('media.movie')].filter(Boolean).join(' · ')}</span>
    </button>
  )
})

/** Cards drawn in each idle moment after a long list's first frame, until all are drawn. */
export const IDLE_STEP = 12

/**
 * How many cards of a long list are drawn (1 Dec): `first` at once, more as
 * soon as scrolling reaches them, and the rest while the frame is idle, so
 * the page opens fast and scrolls as smoothly as with every card drawn.
 */
export function useDrawn(total: number, first: number, view: () => Window | null | undefined): [number, (reach: number) => void] {
  const [drawn, setDrawn] = React.useState(first)
  const grow = React.useCallback((reach: number) => setDrawn((current) => Math.max(current, reach)), [])
  React.useEffect(() => {
    const win = view()
    if (drawn >= total || !win?.requestIdleCallback) return
    const id = win.requestIdleCallback(() => grow(drawn + IDLE_STEP))
    return () => win.cancelIdleCallback(id)
  }, [drawn, total, grow])
  return [drawn, grow]
}

/** Cards a long shelf draws before its track is scrolled; the rest waits behind one spacer of their width (1 Dec). */
export const SHELF_WINDOW = 40
const CARD_WIDTH = 142
const CARD_GAP = 12

/** A titled, horizontally scrolling row of cards with arrow buttons for pointer users. */
export function Shelf({ title, onMore, children, empty }: { title: string; onMore?: (event: ReactMouseEvent) => void; children: ReactNode; empty?: boolean }): ReactElement | null {
  const track = React.useRef<HTMLDivElement>(null)
  const [edges, setEdges] = React.useState({ start: true, end: false })
  const count = React.Children.count(children)
  const [shown, grow] = useDrawn(count, SHELF_WINDOW, () => track.current?.ownerDocument.defaultView)
  const size = React.useRef({ card: CARD_WIDTH, gap: CARD_GAP, measured: false })
  const measure = React.useCallback(() => {
    const element = track.current
    if (!element) return
    setEdges({ start: element.scrollLeft <= 2, end: element.scrollLeft + element.clientWidth >= element.scrollWidth - 2 })
    if (!size.current.measured) {
      const card = element.firstElementChild?.getBoundingClientRect().width ?? 0
      const gap = parseFloat(element.ownerDocument.defaultView?.getComputedStyle(element).columnGap ?? '')
      if (card > 0) size.current = { card, gap: Number.isFinite(gap) ? gap : CARD_GAP, measured: true }
    }
    // Cards stay drawn once reached, and one track width ahead of the visible ones.
    grow(Math.ceil((element.scrollLeft + element.clientWidth * 2) / (size.current.card + size.current.gap)) + 1)
  }, [grow])
  React.useEffect(() => {
    measure()
    const element = track.current
    if (!element) return
    const view = element.ownerDocument.defaultView
    if (!view?.ResizeObserver) return
    const observer = new view.ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [measure, children])
  if (empty) return null
  const scroll = (direction: 1 | -1): void => {
    const element = track.current
    if (element) element.scrollBy({ left: direction * Math.max(200, element.clientWidth * 0.85), behavior: 'smooth' })
  }
  const cards = React.Children.toArray(children)
  const rest = cards.length - shown
  const { card, gap } = size.current
  return (
    <section className="cn-shelf">
      <div className="cn-shelf-head">
        {onMore ? <button type="button" className="cn-shelf-title link" onClick={onMore} onAuxClick={(event) => { if (event.button === 1) onMore(event) }}>{title}<ChevronRight /></button> : <h2 className="cn-shelf-title">{title}</h2>}
      </div>
      <div className="cn-shelf-frame">
        {!edges.start && <button type="button" className="cn-shelf-arrow start" aria-label={uiText('shelf.previous')} onClick={() => scroll(-1)}><ChevronLeft /></button>}
        <div className="cn-shelf-track" ref={track} onScroll={measure}>
          {rest > 0 ? cards.slice(0, shown) : cards}
          {rest > 0 && <span className="cn-shelf-rest" aria-hidden="true" style={{ width: rest * (card + gap) - gap }} />}
        </div>
        {!edges.end && <button type="button" className="cn-shelf-arrow end" aria-label={uiText('shelf.next')} onClick={() => scroll(1)}><ChevronRight /></button>}
      </div>
    </section>
  )
}

/** Cards a long grid draws before the page is scrolled; the rows below wait behind one spacer of their height (1 Dec). */
export const GRID_WINDOW = 60

/** Cards in a wrapping grid, for a whole list or search results. */
export function Grid({ children }: { children: ReactNode }): ReactElement {
  const grid = React.useRef<HTMLDivElement>(null)
  const cards = React.Children.toArray(children)
  const [shown, grow] = useDrawn(cards.length, GRID_WINDOW, () => grid.current?.ownerDocument.defaultView)
  const [layout, setLayout] = React.useState({ columns: 0, row: 0, gap: 0 })
  const long = cards.length > GRID_WINDOW
  const measure = React.useCallback(() => {
    const element = grid.current
    const scroller = element?.closest('.cn-scroll')
    const view = element?.ownerDocument.defaultView
    if (!element || !scroller || !view) return
    const style = view.getComputedStyle(element)
    const columns = style.gridTemplateColumns.split(' ').filter(Boolean).length
    const row = element.firstElementChild?.getBoundingClientRect().height ?? 0
    const gap = parseFloat(style.rowGap) || 0
    if (!columns || !row) return
    setLayout((current) => (current.columns === columns && current.row === row && current.gap === gap ? current : { columns, row, gap }))
    // Rows stay drawn once reached, and one page height below the visible ones.
    const top = element.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    const rows = Math.ceil((scroller.clientHeight * 2 - top) / (row + gap)) + 1
    grow(rows * columns)
  }, [grow])
  React.useLayoutEffect(() => {
    if (!long) return
    measure()
    const scroller = grid.current?.closest('.cn-scroll')
    const view = grid.current?.ownerDocument.defaultView
    if (!scroller || !view) return
    scroller.addEventListener('scroll', measure, { passive: true })
    const observer = view.ResizeObserver ? new view.ResizeObserver(measure) : null
    observer?.observe(scroller)
    return () => { scroller.removeEventListener('scroll', measure); observer?.disconnect() }
  }, [measure, long, children])
  if (!long) return <div className="cn-grid" ref={grid}>{cards}</div>
  const columns = layout.columns || 1
  const drawn = Math.min(cards.length, Math.ceil(shown / columns) * columns)
  const rest = Math.ceil(cards.length / columns) - Math.ceil(drawn / columns)
  return (
    <div className="cn-grid" ref={grid}>
      {cards.slice(0, drawn)}
      {rest > 0 && layout.row > 0 && <span className="cn-grid-rest" aria-hidden="true" style={{ height: rest * (layout.row + layout.gap) - layout.gap }} />}
    </div>
  )
}

/** Skeleton cards while a shelf loads, so the page keeps its height. */
export function LoadingCards({ count = 8 }: { count?: number }): ReactElement {
  return <>{Array.from({ length: count }, (_, index) => <span key={index} className="cn-card cn-card-loading" aria-hidden="true"><span className="cn-card-art" /></span>)}</>
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }): ReactElement {
  return (
    <div className="cn-empty">
      <Clapper />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

function Clapper(): ReactElement {
  return (
    <svg className="cn-empty-icon" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 10h18" /><path d="m7 6 2 4" /><path d="m12 6 2 4" /><path d="m17 6 2 4" />
    </svg>
  )
}

/** The large banner at the top of a page: backdrop art fading into the page, title, facts, overview and actions. */
export function Hero({ backdrop, localArt, title, facts, overview, tagline, actions, kind }: {
  backdrop: string | null
  localArt?: string | null
  title: string
  facts?: ReactNode
  overview?: string
  tagline?: string
  actions?: ReactNode
  kind: 'movie' | 'tv'
}): ReactElement {
  const remote = useImageState(backdrop ? { tmdb: backdrop, size: 'w1280' } : null)
  const local = useImageState(!backdrop && localArt ? { local: localArt } : null)
  const url = remote.url ?? local.url
  // The banner keeps its full height while the art loads (30 Nov): no jump when it arrives.
  const pending = remote.pending || local.pending
  return (
    <section className={`cn-hero${url || pending ? '' : ' cn-hero-plain'}`}>
      {url ? <img className="cn-hero-art" src={url} alt="" draggable={false} decoding="async" /> : pending && <span className="cn-hero-art cn-pending" aria-hidden="true" />}
      <div className="cn-hero-shade" aria-hidden="true" />
      <div className="cn-hero-body">
        <span className="cn-hero-kind">{kind === 'tv' ? <Tv /> : <Film />}{kind === 'tv' ? uiText('media.tv') : uiText('media.movie')}</span>
        <h1 className="cn-hero-title">{title}</h1>
        {tagline && <p className="cn-hero-tagline">{tagline}</p>}
        {facts && <div className="cn-hero-facts">{facts}</div>}
        {overview && <p className="cn-hero-overview">{overview}</p>}
        {actions && <div className="cn-hero-actions">{actions}</div>}
      </div>
    </section>
  )
}

export function Button({ primary = false, icon, children, onClick, disabled, title }: { primary?: boolean; icon?: ReactNode; children: ReactNode; onClick: (event: ReactMouseEvent<HTMLButtonElement>) => void; disabled?: boolean; title?: string }): ReactElement {
  return (
    <button type="button" className={`cn-button${primary ? ' primary' : ''}`} onClick={onClick} disabled={disabled} title={title}>
      {icon}<span>{children}</span>
    </button>
  )
}

export function ListButton({ title }: { title: CardTitle }): ReactElement {
  const store = currentStore()
  const listed = useStoreValue((value) => value.isListed(title))
  return (
    <Button icon={listed ? <Check /> : <Plus />} onClick={() => store.toggleListed(title)}>
      {listed ? uiText('title.inList') : uiText('title.addToList')}
    </Button>
  )
}

export function Attribution(): ReactElement {
  return <p className="cn-attribution">{uiText('attribution')}</p>
}
