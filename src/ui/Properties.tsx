import type { ReactElement, ReactNode } from 'react'
import { METADATA_PANEL_SEGMENT_V1, type MetadataPanelSegmentContext, type ValleyPluginApi } from '@valley/plugin-sdk'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { useImage } from '../data/images'
import { MAIN_INSTANCE, type Route } from '../data/navigation'
import { detailQuery, toDetail, toReviews, type CrewMember, type Media, type Provider, type Review, type TitleDetail } from '../model/tmdb'
import type { LocalItem } from '../model/library'
import { useAsync, useStore, type Async } from './hooks'
import { fileLabel, playFile } from './parts'
import { formatRuntime } from './TitlePage'
import { External, Play, Star } from './icons'

const svgIcon = (body: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`)}`
export const SEGMENT_ICONS = {
  details: svgIcon('<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18"/><path d="m7 6 2 4"/><path d="m12 6 2 4"/><path d="m17 6 2 4"/>'),
  cast: svgIcon('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/><path d="M16 3.1a4 4 0 0 1 0 7.8"/>'),
  reviews: svgIcon('<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/>')
} as const

const CREW_ORDER = ['Directing', 'Writing', 'Production', 'Camera', 'Editing', 'Sound', 'Art', 'Costume & Make-Up', 'Visual Effects', 'Crew', 'Lighting']
const REVIEW_LINES_FOLDED = 8
const departmentKey = (department: string): string => `properties.department.${department.replace(/[^A-Za-z]/g, '')}`
/** TMDB's department names are English; the known ones are translated, others shown as TMDB names them. */
export function departmentLabel(department: string): string {
  return CREW_ORDER.includes(department) ? uiText(departmentKey(department)) : department
}

/** The route of the Cinema tab Properties describes. */
function useRoute(context: MetadataPanelSegmentContext): Route {
  const store = useStore()
  return store.navigation.route(context.tab?.instanceId ?? context.subject?.instanceId ?? MAIN_INSTANCE)
}

function titleOf(route: Route, store: ReturnType<typeof useStore>): { media: Media; id: number } | null {
  if (route.page === 'title') return { media: route.media, id: route.id }
  if (route.page === 'local') {
    const item = store.library.byKey.get(route.key)
    const match = item ? store.match(item) : null
    return match ? { media: match.media, id: match.id } : null
  }
  return null
}

function useDetail(title: { media: Media; id: number } | null): Async<TitleDetail> | null {
  const store = useStore()
  const region = store.settings.region
  const detail = useAsync(title && store.credential === 'ok' ? `${title.media}/${title.id}|${region}` : null, async () => {
    const value = toDetail(await store.tmdb.get(`${title!.media}/${title!.id}`, detailQuery(title!.media)), title!.media, region)
    if (!value) throw Object.assign(new Error('Not a title'), { code: 'NOT_FOUND' })
    return value
  })
  return title && store.credential === 'ok' ? detail : null
}

function Frame({ children }: { children: ReactNode }): ReactElement {
  return <div className="cn-props-frame" data-plugin-widget-layout="fill"><api.ui.ScrollPanel fill><div className="right-panel-body props-info cn-props">{children}</div></api.ui.ScrollPanel></div>
}

function Rows({ rows }: { rows: Array<[string, ReactNode]> }): ReactElement {
  return (
    <dl className="props-info-table">
      {rows.filter(([, value]) => value !== '' && value !== null && value !== undefined && value !== false).map(([key, value]) => (
        <div className="props-info-row" key={key}>
          <dt className="props-info-key">{key}</dt>
          <dd className="props-info-value">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Heading({ children }: { children: ReactNode }): ReactElement {
  return <h3 className="cn-props-heading">{children}</h3>
}

function Note({ children }: { children: ReactNode }): ReactElement {
  return <p className="cn-props-note">{children}</p>
}

function Waiting({ state }: { state: Async<unknown> | null }): ReactElement | null {
  if (!state) return <Note>{uiText('properties.connect')}</Note>
  if (state.status === 'loading') return <api.ui.ContentLoader compact label={uiText('grid.loading')} />
  if (state.status === 'error') return <Note>{state.code === 'NOT_FOUND' ? uiText('error.NOT_FOUND') : uiText('error.generic')}</Note>
  return null
}

function formatDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return ''
  try {
    return new Intl.DateTimeFormat(api.ui.language(), { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`))
  } catch {
    return iso
  }
}

function formatMoney(value: number | null): string {
  if (!value) return ''
  try {
    return new Intl.NumberFormat(api.ui.language(), { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(value)
  } catch {
    return `$${value}`
  }
}

function formatNumber(value: number): string {
  try { return new Intl.NumberFormat(api.ui.language()).format(value) } catch { return String(value) }
}

export function formatSize(bytes: number): string {
  if (!bytes) return ''
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++ }
  return `${value >= 10 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`
}

function languageName(code: string): string {
  if (!code) return ''
  try { return new Intl.DisplayNames([api.ui.language()], { type: 'language' }).of(code) ?? code } catch { return code }
}

function openUrl(url: string, event?: { metaKey: boolean; ctrlKey: boolean }): void {
  void api.files.openExternalUrl(url, event && (event.metaKey || event.ctrlKey) ? { newTab: true } : undefined)
}

function LinkRow({ links }: { links: Array<[string, string]> }): ReactElement | null {
  const shown = links.filter(([, url]) => url)
  if (!shown.length) return null
  return (
    <div className="cn-props-links">
      {shown.map(([label, url]) => (
        <button key={label} type="button" className="cn-props-link" onClick={(event) => openUrl(url, event)}><External />{label}</button>
      ))}
    </div>
  )
}

function ProviderLogo({ provider }: { provider: Provider }): ReactElement {
  const url = useImage({ tmdb: provider.logo, size: 'w92' })
  return (
    <span className="cn-provider" title={provider.name}>
      {url ? <img src={url} alt="" draggable={false} /> : <span className="cn-provider-fallback">{provider.name.slice(0, 2)}</span>}
      <span className="cn-provider-name">{provider.name}</span>
    </span>
  )
}

function Providers({ detail }: { detail: TitleDetail }): ReactElement | null {
  if (!detail.providers.length) return null
  const kinds = (['stream', 'rent', 'buy'] as const).filter((kind) => detail.providers.some((provider) => provider.kind === kind))
  return (
    <section className="cn-props-section">
      <Heading>{uiText('properties.whereToWatch')}</Heading>
      {kinds.map((kind) => (
        <div key={kind} className="cn-provider-group">
          <span className="cn-provider-kind">{uiText(`properties.provider.${kind}`)}</span>
          <div className="cn-providers">{detail.providers.filter((provider) => provider.kind === kind).map((provider) => <ProviderLogo key={`${kind}:${provider.id}`} provider={provider} />)}</div>
        </div>
      ))}
      <Note>{uiText('properties.providersCredit')}</Note>
    </section>
  )
}

function LocalSection({ item }: { item: LocalItem }): ReactElement {
  const size = item.files.reduce((total, file) => total + (file.size ?? 0), 0)
  const folder = item.files[0].path.slice(0, item.files[0].path.lastIndexOf('/'))
  return (
    <section className="cn-props-section">
      <Heading>{uiText('title.yourFiles')}</Heading>
      <Rows rows={[
        [uiText('properties.files'), item.kind === 'tv' ? plural('local.episodes', item.files.length) : String(item.files.length)],
        [uiText('properties.size'), formatSize(size)],
        [uiText('properties.folder'), <span className="cn-props-path" title={folder}>{folder}</span>],
        [uiText('properties.added'), item.addedAt ? formatDate(new Date(item.addedAt).toISOString().slice(0, 10)) : '']
      ]} />
      <div className="cn-props-files">
        {item.files.slice(0, 50).map((file) => (
          <button key={file.path} type="button" className="cn-props-file" onClick={(event) => playFile(file, event)} title={file.path}><Play /><span>{fileLabel(file)}</span></button>
        ))}
      </div>
    </section>
  )
}

function DetailHeader({ detail }: { detail: TitleDetail }): ReactElement {
  const poster = useImage({ tmdb: detail.poster, size: 'w342' })
  return (
    <div className="cn-props-header">
      <span className="cn-props-poster">{poster ? <img src={poster} alt="" draggable={false} /> : null}</span>
      <span className="cn-props-title">
        <strong>{detail.title}</strong>
        {detail.tagline && <em>{detail.tagline}</em>}
        {detail.rating > 0 && <span className="cn-props-rating"><Star />{detail.rating.toFixed(1)}<span>{uiText('properties.votes', { count: formatNumber(detail.voteCount) })}</span></span>}
      </span>
    </div>
  )
}

function LibrarySummary(): ReactElement {
  const store = useStore()
  const { items } = store.library
  const episodes = items.filter((item) => item.kind === 'tv').reduce((total, item) => total + item.files.length, 0)
  const size = items.reduce((total, item) => total + item.files.reduce((sum, file) => sum + (file.size ?? 0), 0), 0)
  return (
    <>
      <Heading>{uiText('mode.library')}</Heading>
      <Rows rows={[
        [uiText('library.all'), String(items.length)],
        [uiText('library.movie'), String(items.filter((item) => item.kind === 'movie').length)],
        [uiText('library.tv'), String(items.filter((item) => item.kind === 'tv').length)],
        [uiText('properties.episodes'), String(episodes)],
        [uiText('library.unmatched'), String(items.filter((item) => !store.match(item)).length)],
        [uiText('properties.size'), formatSize(size)],
        [uiText('settings.libraryPath.title'), <span className="cn-props-path" title={store.settings.libraryPath}>{store.settings.libraryPath || '—'}</span>]
      ]} />
      <Heading>{uiText('mode.catalogue')}</Heading>
      <Rows rows={[
        [uiText('nav.myList'), String(store.state.myList.length)],
        ['TMDB', store.credential === 'ok' ? uiText('settings.key.stateOk') : uiText('settings.key.stateAbsent')],
        [uiText('settings.region.title'), store.settings.region]
      ]} />
    </>
  )
}

function DetailsSegment(context: MetadataPanelSegmentContext): ReactElement {
  const store = useStore()
  const route = useRoute(context)
  const title = titleOf(route, store)
  const detail = useDetail(title)
  const local = title ? store.localFor(title.media, title.id) : route.page === 'local' ? store.library.byKey.get(route.key) : undefined
  if (!title) {
    if (route.page === 'local' && local) return <Frame><Heading>{local.title}</Heading><Note>{uiText('local.identifyHint')}</Note><LocalSection item={local} /></Frame>
    return <Frame><LibrarySummary /></Frame>
  }
  if (!detail || detail.status !== 'ready') return <Frame><Waiting state={detail} />{local && <LocalSection item={local} />}</Frame>
  const value = detail.value
  const tv = value.media === 'tv'
  const directors = value.crew.filter((person) => person.job === 'Director').map((person) => person.name)
  const writers = [...new Set(value.crew.filter((person) => person.department === 'Writing').map((person) => person.name))].slice(0, 4)
  return (
    <Frame>
      <DetailHeader detail={value} />
      <Rows rows={[
        [uiText('properties.type'), tv ? uiText('media.tv') : uiText('media.movie')],
        [tv ? uiText('properties.firstAired') : uiText('properties.released'), formatDate(value.releaseDate)],
        [uiText('properties.lastAired'), formatDate(value.lastAirDate)],
        [uiText('properties.runtime'), formatRuntime(value.runtime)],
        [uiText('title.season'), tv && value.seasons.length ? plural('title.seasons', value.seasons.length) : ''],
        [uiText('properties.episodes'), value.episodeCount ? String(value.episodeCount) : ''],
        [uiText('properties.certification'), value.certification],
        [uiText('title.status'), value.status],
        [uiText('title.genres'), value.genres.map((genre) => genre.name).join(', ')],
        [tv ? uiText('title.createdBy') : uiText('title.directedBy'), (tv ? value.creators : directors).join(', ')],
        [uiText('properties.writtenBy'), tv ? '' : writers.join(', ')],
        [uiText('title.originalTitle'), value.originalTitle !== value.title ? value.originalTitle : ''],
        [uiText('properties.originalLanguage'), languageName(value.originalLanguage)],
        [uiText('properties.languages'), value.languages.join(', ')],
        [uiText('properties.countries'), value.countries.join(', ')],
        [tv ? uiText('properties.networks') : uiText('properties.studios'), (tv ? value.networks : value.companies).join(', ')],
        [uiText('properties.budget'), formatMoney(value.budget)],
        [uiText('properties.revenue'), formatMoney(value.revenue)]
      ]} />
      <LinkRow links={[
        ['TMDB', `https://www.themoviedb.org/${value.media}/${value.id}`],
        ['IMDb', value.imdbId ? `https://www.imdb.com/title/${value.imdbId}/` : ''],
        [uiText('properties.trailer'), value.trailer ? `https://www.youtube.com/watch?v=${value.trailer}` : ''],
        [uiText('properties.homepage'), value.homepage]
      ]} />
      <Providers detail={value} />
      {value.keywords.length > 0 && (
        <section className="cn-props-section">
          <Heading>{uiText('properties.keywords')}</Heading>
          <div className="cn-props-chips">{value.keywords.map((keyword) => <span key={keyword} className="cn-props-chip">{keyword}</span>)}</div>
        </section>
      )}
      {local && <LocalSection item={local} />}
    </Frame>
  )
}

function Portrait({ path, name }: { path: string | null; name: string }): ReactElement {
  const url = useImage({ tmdb: path, size: 'w185' })
  return <span className="cn-props-portrait">{url ? <img src={url} alt="" draggable={false} /> : name.slice(0, 1)}</span>
}

function PersonRow({ name, role, profile }: { name: string; role: string; profile: string | null }): ReactElement {
  return (
    <div className="cn-props-person">
      <Portrait path={profile} name={name} />
      <span className="cn-props-person-text"><span className="cn-props-person-name">{name}</span>{role && <span className="cn-props-person-role">{role}</span>}</span>
    </div>
  )
}

export function crewByDepartment(crew: readonly CrewMember[]): Array<{ department: string; people: Array<{ id: number; name: string; jobs: string[]; profile: string | null }> }> {
  const groups = new Map<string, Map<number, { id: number; name: string; jobs: string[]; profile: string | null }>>()
  for (const person of crew) {
    const department = person.department || 'Crew'
    const people = groups.get(department) ?? new Map()
    const known = people.get(person.id)
    if (known) { if (person.job && !known.jobs.includes(person.job)) known.jobs.push(person.job) } else people.set(person.id, { id: person.id, name: person.name, jobs: person.job ? [person.job] : [], profile: person.profile })
    groups.set(department, people)
  }
  const rank = (department: string): number => { const index = CREW_ORDER.indexOf(department); return index < 0 ? CREW_ORDER.length : index }
  return [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b)).map(([department, people]) => ({ department, people: [...people.values()] }))
}

function CastSegment(context: MetadataPanelSegmentContext): ReactElement {
  const store = useStore()
  const title = titleOf(useRoute(context), store)
  const detail = useDetail(title)
  const [showAll, setShowAll] = React.useState(false)
  if (!title) return <Frame><Note>{uiText('properties.openTitle')}</Note></Frame>
  if (!detail || detail.status !== 'ready') return <Frame><Waiting state={detail} /></Frame>
  const { cast, crew } = detail.value
  const shownCast = showAll ? cast : cast.slice(0, 24)
  return (
    <Frame>
      <Heading>{uiText('title.cast')} <span className="cn-props-count">{cast.length}</span></Heading>
      {cast.length ? shownCast.map((person) => <PersonRow key={`${person.id}:${person.role}`} name={person.name} role={person.role} profile={person.profile} />) : <Note>{uiText('properties.noCast')}</Note>}
      {cast.length > shownCast.length && <button type="button" className="cn-props-more" onClick={() => setShowAll(true)}>{uiText('properties.showAllCast', { count: cast.length })}</button>}
      {crewByDepartment(crew).map((group) => (
        <section key={group.department} className="cn-props-section">
          <Heading>{departmentLabel(group.department)}</Heading>
          {group.people.slice(0, 12).map((person) => <PersonRow key={person.id} name={person.name} role={person.jobs.join(', ')} profile={person.profile} />)}
        </section>
      ))}
    </Frame>
  )
}

function ReviewCard({ review }: { review: Review }): ReactElement {
  const [open, setOpen] = React.useState(false)
  const long = review.content.length > 600 || review.content.split('\n').length > REVIEW_LINES_FOLDED
  return (
    <article className="cn-review">
      <header className="cn-review-head">
        <span className="cn-review-avatar" aria-hidden="true">{review.author.slice(0, 1).toUpperCase()}</span>
        <span className="cn-review-who">
          <span className="cn-review-author">{review.author}</span>
          <span className="cn-review-date">{formatDate(review.date)}</span>
        </span>
        {review.rating !== null && <span className="cn-review-rating"><Star />{review.rating % 1 ? review.rating.toFixed(1) : review.rating}<span>/10</span></span>}
      </header>
      <p className={`cn-review-text${open || !long ? '' : ' folded'}`}>{review.content.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n')}</p>
      <div className="cn-review-actions">
        {long && <button type="button" className="cn-props-more" onClick={() => setOpen((value) => !value)}>{open ? uiText('properties.showLess') : uiText('properties.readMore')}</button>}
        {review.url && <button type="button" className="cn-props-link" onClick={(event) => openUrl(review.url, event)}><External />TMDB</button>}
      </div>
    </article>
  )
}

/** Reviews in the interface language, or in English when there are none in it. */
export async function loadReviews(get: (path: string, query: Record<string, string | number>) => Promise<unknown>, media: Media, id: number, page: number, language: string): Promise<{ reviews: Review[]; totalPages: number; english: boolean }> {
  const own = toReviews(await get(`${media}/${id}/reviews`, { page }))
  if (own.results.length || language === 'en' || page > 1) return { reviews: own.results, totalPages: own.totalPages, english: false }
  const english = toReviews(await get(`${media}/${id}/reviews`, { page, language: 'en-US' }))
  return { reviews: english.results, totalPages: english.totalPages, english: english.results.length > 0 }
}

function ReviewsSegment(context: MetadataPanelSegmentContext): ReactElement {
  const store = useStore()
  const title = titleOf(useRoute(context), store)
  const [pages, setPages] = React.useState(1)
  const key = title && store.credential === 'ok' ? `${title.media}/${title.id}/reviews|${pages}` : null
  const reviews = useAsync(key, async () => {
    const all: Review[] = []
    let totalPages = 1
    let english = false
    for (let page = 1; page <= pages; page++) {
      const result = await loadReviews((path, query) => store.tmdb.get(path, query), title!.media, title!.id, page, api.ui.language())
      all.push(...result.reviews)
      totalPages = result.totalPages
      english ||= result.english
    }
    return { all, totalPages, english }
  })
  React.useEffect(() => setPages(1), [title?.media, title?.id])
  if (!title) return <Frame><Note>{uiText('properties.openTitle')}</Note></Frame>
  if (store.credential !== 'ok') return <Frame><Waiting state={null} /></Frame>
  if (reviews.status !== 'ready') return <Frame><Waiting state={reviews} /></Frame>
  const { all, totalPages, english } = reviews.value
  return (
    <Frame>
      <Heading>{uiText('properties.reviews')} <span className="cn-props-count">{all.length}</span></Heading>
      {english && <Note>{uiText('properties.reviewsEnglish')}</Note>}
      {all.length ? all.map((review) => <ReviewCard key={review.id} review={review} />) : <Note>{uiText('properties.noReviews')}</Note>}
      {pages < totalPages && <button type="button" className="cn-props-more" onClick={() => setPages((value) => value + 1)}>{uiText('grid.more')}</button>}
    </Frame>
  )
}

/** Cinema's three Properties tabs for its main tabs: Details, Cast & crew, Reviews. */
export function registerProperties(pluginApi: ValleyPluginApi): () => void {
  const segments = [
    { id: 'cinema.details', label: 'Details', labelKey: 'properties.tab.details', icon: SEGMENT_ICONS.details, render: (context: MetadataPanelSegmentContext) => <DetailsSegment {...context} /> },
    { id: 'cinema.cast', label: 'Cast & crew', labelKey: 'properties.tab.cast', icon: SEGMENT_ICONS.cast, render: (context: MetadataPanelSegmentContext) => <CastSegment {...context} /> },
    { id: 'cinema.reviews', label: 'Reviews', labelKey: 'properties.tab.reviews', icon: SEGMENT_ICONS.reviews, render: (context: MetadataPanelSegmentContext) => <ReviewsSegment {...context} /> }
  ]
  const offs = segments.map((segment) => pluginApi.interop.extensions.provide(METADATA_PANEL_SEGMENT_V1, { ...segment, pluginSurfaces: ['main_workspace'] as 'main_workspace'[] }))
  return () => { for (const off of offs) off() }
}
