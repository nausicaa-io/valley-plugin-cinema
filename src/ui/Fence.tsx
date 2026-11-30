/**
 * The ```cinema``` code block: a film, series, episode or person from TMDB, a
 * list of titles or the user's own list, drawn in a note as a card, posters
 * or inline chips. A click opens the title in Cinema.
 *
 *   ```cinema
 *   title: Sintel (2010)      film: / series: / person: / id: + type:
 *   season: 1                 with episode: an episode card
 *   episode: 2
 *   style: card               card | poster | inline
 *   show:                     facts, tagline, overview, genres, crew, cast, where
 *     - overview
 *   ```
 *
 * `titles:` (a list) or `list: my list` draw several titles; `limit` caps them.
 */
import type { ReactElement, ReactNode, MouseEvent as ReactMouseEvent } from 'react'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { useImage } from '../data/images'
import { currentStore } from '../data/store'
import type { Route } from '../data/navigation'
import { episodeFile } from '../model/library'
import { parseCinemaFence, type CinemaFence, type FenceDetail, type FenceStyle, type TitleRef } from '../model/fence'
import {
  bestMatch, detailQuery, episodeQuery, knownForCredits, personQuery, toDetail, toEpisodeDetail, toPage, toPerson, toPersonResults,
  type EpisodeDetail, type Media, type PersonDetail, type TitleCard, type TitleDetail
} from '../model/tmdb'
import type { SavedTitle } from '../model/state'
import { isNewTab, useAsync, useStoreData, type Async } from './hooks'
import { departmentLabel, episodeCode, formatDate } from './format'
import { formatRuntime } from './TitlePage'
import { Attribution, Button, ListButton, PosterCard, Rating, playFile, routeOf } from './parts'
import { ProviderLogo } from './Properties'
import { Check, External, Film, Play, Tv, User } from './icons'
import codeBlockExamples from '../codeBlockExamples.json'

type Found<T> = Async<T | null>

const searchYear = (media: Media): string => (media === 'movie' ? 'primary_release_year' : 'first_air_date_year')

/** The TMDB title a block names: its id as written, else the best search match. */
function useTitleCard(ref: TitleRef): Found<TitleCard> {
  const store = useStoreData()
  const region = store.settings.region
  const known = ref.id !== null && ref.media !== null
  const key = store.credential !== 'ok' ? null : known
    ? `${ref.media}/${ref.id}|${region}`
    : `fence-search:${ref.media ?? 'multi'}:${ref.query}:${ref.year ?? ''}:${store.settings.includeAdult}`
  return useAsync<TitleCard | null>(key, async () => {
    if (known) return toDetail(await store.tmdb.get(`${ref.media}/${ref.id}`, detailQuery(ref.media!)), ref.media!, region)
    const adult = store.settings.includeAdult
    if (ref.media) {
      const query: Record<string, string | number | boolean> = { query: ref.query, include_adult: adult }
      if (ref.year !== null) query[searchYear(ref.media)] = ref.year
      let page = toPage(await store.tmdb.get(`search/${ref.media}`, query), ref.media)
      if (!page.results.length && ref.year !== null) page = toPage(await store.tmdb.get(`search/${ref.media}`, { query: ref.query, include_adult: adult }), ref.media)
      return bestMatch(page.results, ref.query, ref.year)
    }
    // search/multi has no year filter, so a dated name searches films and series with it (24 Nov: "Spring (2019)" found "One Spring Night").
    if (ref.year !== null) {
      const [films, series] = await Promise.all((['movie', 'tv'] as const).map(async (media) => toPage(await store.tmdb.get(`search/${media}`, { query: ref.query, include_adult: adult, [searchYear(media)]: ref.year! }), media).results))
      const found = bestMatch([...films, ...series], ref.query, ref.year)
      if (found) return found
    }
    return bestMatch(toPage(await store.tmdb.get('search/multi', { query: ref.query, include_adult: adult })).results, ref.query, ref.year)
  })
}

/** The same request and cache entry as the title page, so opening it from the block is instant. */
function useTitleDetail(card: { media: Media; id: number } | null): Found<TitleDetail> {
  const store = useStoreData()
  const region = store.settings.region
  const key = card && store.credential === 'ok' ? `${card.media}/${card.id}|${region}` : null
  return useAsync<TitleDetail | null>(key, async () => toDetail(await store.tmdb.get(`${card!.media}/${card!.id}`, detailQuery(card!.media)), card!.media, region))
}

function open(route: Route, event: ReactMouseEvent): void {
  event.preventDefault()
  event.stopPropagation()
  currentStore().go(route, { newTab: isNewTab(event) })
}

const clickable = (onOpen: (event: ReactMouseEvent) => void) => ({
  onClick: onOpen,
  onAuxClick: (event: ReactMouseEvent) => { if (event.button === 1) onOpen(event) }
})

function Note({ children, action }: { children: ReactNode; action?: ReactNode }): ReactElement {
  return <div className="cn-fence-note">{children}{action}</div>
}

function Failure({ state, query }: { state: Found<unknown>; query: string }): ReactElement | null {
  if (state.status === 'loading') return <div className="cn-fence-loading" aria-busy="true" />
  if (state.status === 'error') return <Note>{state.code === 'UNAUTHORIZED' ? uiText('error.UNAUTHORIZED') : uiText('error.generic')}</Note>
  if (state.value === null) return <Note>{uiText('fence.notFound', { query })}</Note>
  return null
}

const refLabel = (ref: TitleRef): string => ref.query || `${ref.media === 'tv' ? 'series' : 'movie'}/${ref.id}`

// ---- titles --------------------------------------------------------------

function Facts({ detail, local }: { detail: TitleDetail; local: boolean }): ReactElement {
  return (
    <div className="cn-fence-facts">
      <span className="cn-fence-kind">{detail.media === 'tv' ? <Tv /> : <Film />}{detail.media === 'tv' ? uiText('media.tv') : uiText('media.movie')}</span>
      {detail.year && <span>{detail.year}</span>}
      {detail.media === 'movie' && detail.runtime ? <span>{formatRuntime(detail.runtime)}</span> : null}
      {detail.media === 'tv' && detail.seasons.length ? <span>{plural('title.seasons', detail.seasons.length)}</span> : null}
      {detail.certification && <span className="cn-cert">{detail.certification}</span>}
      <Rating value={detail.rating} />
      {local && <span className="cn-pill"><Check />{uiText('title.inLibrary')}</span>}
    </div>
  )
}

function Line({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return <div className="cn-fence-line"><span className="cn-fence-label">{label}</span><span className="cn-fence-value">{children}</span></div>
}

function TitleCardView({ detail, details }: { detail: TitleDetail; details: readonly FenceDetail[] }): ReactElement {
  const store = useStoreData()
  const poster = useImage({ tmdb: detail.poster, size: 'w342' })
  const local = store.localFor(detail.media, detail.id)
  const go = (event: ReactMouseEvent): void => open(routeOf(detail), event)
  const has = (detail: FenceDetail): boolean => details.includes(detail)
  const crew = detail.creators.slice(0, 3).join(', ')
  const cast = detail.cast.slice(0, 6).map((person) => person.name).join(', ')
  const streams = detail.providers.filter((provider) => provider.kind === 'stream')
  const providers = streams.length ? streams : detail.providers
  return (
    <div className="cn-fence-card">
      <button type="button" className="cn-fence-poster" title={detail.title} {...clickable(go)}>
        {poster ? <img src={poster} alt="" draggable={false} /> : <span className="cn-fence-poster-empty">{detail.media === 'tv' ? <Tv /> : <Film />}</span>}
      </button>
      <div className="cn-fence-body">
        <button type="button" className="cn-fence-title" {...clickable(go)}>{detail.title}</button>
        {has('facts') && <Facts detail={detail} local={Boolean(local)} />}
        {has('tagline') && detail.tagline && <p className="cn-fence-tagline">{detail.tagline}</p>}
        {has('overview') && detail.overview && <p className="cn-fence-overview">{detail.overview}</p>}
        {has('genres') && detail.genres.length > 0 && <Line label={uiText('title.genres')}>{detail.genres.map((genre) => genre.name).join(', ')}</Line>}
        {has('crew') && crew && <Line label={detail.media === 'tv' ? uiText('title.createdBy') : uiText('title.directedBy')}>{crew}</Line>}
        {has('cast') && cast && <Line label={uiText('title.cast')}>{cast}</Line>}
        {has('where') && providers.length > 0 && (
          <div className="cn-fence-where">
            <div className="cn-providers">{providers.slice(0, 8).map((provider) => <ProviderLogo key={`${provider.kind}:${provider.id}`} provider={provider} />)}</div>
            <span className="cn-fence-credit">{uiText('properties.providersCredit')}</span>
          </div>
        )}
        <div className="cn-fence-actions">
          {local?.files[0] && <Button primary icon={<Play />} onClick={(event) => playFile(local.files[0], event)}>{uiText('title.play')}</Button>}
          <Button icon={<External />} onClick={go}>{uiText('fence.open')}</Button>
          <ListButton title={detail} />
          {detail.trailer && <Button icon={<Play />} onClick={() => store.playTrailer(detail.trailer!, detail.title)}>{uiText('properties.trailer')}</Button>}
        </div>
      </div>
    </div>
  )
}

function Chip({ icon, art, label, sub, onOpen, round = false }: { icon: ReactNode; art: string | null; label: string; sub?: string; onOpen: (event: ReactMouseEvent) => void; round?: boolean }): ReactElement {
  return (
    <button type="button" className="cn-fence-chip" title={`${label}${sub ? ` · ${sub}` : ''}\n${uiText('attribution')}`} {...clickable(onOpen)}>
      <span className={`cn-fence-chip-art${round ? ' round' : ''}`}>{art ? <img src={art} alt="" draggable={false} /> : icon}</span>
      <span className="cn-fence-chip-label">{label}</span>
      {sub && <span className="cn-fence-chip-sub">{sub}</span>}
    </button>
  )
}

function TitleChip({ card }: { card: TitleCard | SavedTitle }): ReactElement {
  const art = useImage({ tmdb: card.poster, size: 'w92' })
  return <Chip icon={card.media === 'tv' ? <Tv /> : <Film />} art={art} label={card.title} sub={card.year} onOpen={(event) => open(routeOf(card), event)} />
}

function TitleDetailCard({ card, details }: { card: { media: Media; id: number }; details: readonly FenceDetail[] }): ReactElement | null {
  const detail = useTitleDetail(card)
  if (detail.status !== 'ready' || !detail.value) return <Failure state={detail} query={`${card.media}/${card.id}`} />
  return <TitleCardView detail={detail.value} details={details} />
}

/** One named title in the chosen style. */
function FenceTitle({ titleRef, style, details }: { titleRef: TitleRef; style: FenceStyle; details: readonly FenceDetail[] }): ReactElement | null {
  const card = useTitleCard(titleRef)
  if (card.status !== 'ready' || !card.value) return <Failure state={card} query={refLabel(titleRef)} />
  if (style === 'inline') return <TitleChip card={card.value} />
  if (style === 'poster') return <PosterCard title={card.value} />
  return 'cast' in card.value ? <TitleCardView detail={card.value as TitleDetail} details={details} /> : <TitleDetailCard card={card.value} details={details} />
}

// ---- episodes ------------------------------------------------------------

function EpisodeCardView({ show, episode, style }: { show: TitleCard; episode: EpisodeDetail; style: FenceStyle }): ReactElement {
  const store = useStoreData()
  const still = useImage(style === 'inline' ? { tmdb: show.poster, size: 'w92' } : { tmdb: episode.still ?? show.backdrop, size: 'w780' })
  const file = episodeFile(store.localFor('tv', show.id), episode.season, episode.episode)
  const code = episodeCode(episode.season, episode.episode)
  const go = (event: ReactMouseEvent): void => open({ page: 'episode', id: show.id, season: episode.season, episode: episode.episode }, event)
  if (style === 'inline') return <Chip icon={<Tv />} art={still} label={`${show.title} · ${code}`} sub={episode.name} onOpen={go} />
  return (
    <div className="cn-fence-card cn-fence-episode">
      <button type="button" className="cn-fence-still" title={episode.name} {...clickable(go)}>
        {still ? <img src={still} alt="" draggable={false} /> : <span className="cn-fence-poster-empty"><Tv /></span>}
      </button>
      <div className="cn-fence-body">
        <button type="button" className="cn-fence-show" {...clickable((event) => open(routeOf(show), event))}>{show.title}</button>
        <button type="button" className="cn-fence-title" {...clickable(go)}>{code} · {episode.name || uiText('title.episode', { number: episode.episode })}</button>
        <div className="cn-fence-facts">
          {episode.airDate && <span>{formatDate(episode.airDate)}</span>}
          {episode.runtime ? <span>{formatRuntime(episode.runtime)}</span> : null}
          <Rating value={episode.rating} />
          {file && <span className="cn-pill"><Check />{uiText('title.inLibrary')}</span>}
        </div>
        {episode.overview && <p className="cn-fence-overview">{episode.overview}</p>}
        <div className="cn-fence-actions">
          {file && <Button primary icon={<Play />} onClick={(event) => playFile(file, event)}>{uiText('title.play')}</Button>}
          <Button icon={<External />} onClick={go}>{uiText('fence.open')}</Button>
          {episode.trailer && <Button icon={<Play />} onClick={() => store.playTrailer(episode.trailer!, episode.name || show.title)}>{uiText('properties.trailer')}</Button>}
        </div>
      </div>
    </div>
  )
}

function FenceEpisode({ titleRef, season, episode, style }: { titleRef: TitleRef; season: number; episode: number; style: FenceStyle }): ReactElement | null {
  const store = useStoreData()
  const show = useTitleCard(titleRef)
  const id = show.status === 'ready' ? show.value?.id ?? null : null
  const path = id !== null ? `tv/${id}/season/${season}/episode/${episode}` : null
  const detail = useAsync<EpisodeDetail | null>(path && store.credential === 'ok' ? path : null, async () => toEpisodeDetail(await store.tmdb.get(path!, episodeQuery()), id!))
  if (show.status !== 'ready' || !show.value) return <Failure state={show} query={refLabel(titleRef)} />
  if (detail.status === 'error' && detail.code === 'NOT_FOUND') return <Note>{uiText('fence.notFound', { query: `${show.value.title} ${episodeCode(season, episode)}` })}</Note>
  if (detail.status !== 'ready' || !detail.value) return <Failure state={detail} query={`${show.value.title} ${episodeCode(season, episode)}`} />
  return <EpisodeCardView show={show.value} episode={detail.value} style={style} />
}

// ---- people --------------------------------------------------------------

function PersonView({ person, style }: { person: PersonDetail; style: FenceStyle }): ReactElement {
  const portrait = useImage({ tmdb: person.profile, size: style === 'inline' ? 'w92' : 'w342' })
  const go = (event: ReactMouseEvent): void => open({ page: 'person', id: person.id }, event)
  const department = person.knownFor ? departmentLabel(person.knownFor) : ''
  if (style === 'inline') return <Chip icon={<User />} art={portrait} label={person.name} sub={department} onOpen={go} round />
  const known = knownForCredits(person, style === 'poster' ? 8 : 4)
  if (style === 'poster') {
    return (
      <div className="cn-fence-person-posters">
        <button type="button" className="cn-fence-portrait" title={person.name} {...clickable(go)}>
          {portrait ? <img src={portrait} alt="" draggable={false} /> : <User />}
          <span>{person.name}</span>
        </button>
        {known.map((credit) => <PosterCard key={`${credit.media}:${credit.id}`} title={credit} subtitle={credit.roles.join(', ') || credit.year} />)}
      </div>
    )
  }
  const born = person.birthday ? [formatDate(person.birthday), person.placeOfBirth].filter(Boolean).join(' · ') : person.placeOfBirth
  return (
    <div className="cn-fence-card cn-fence-person">
      <button type="button" className="cn-fence-avatar" title={person.name} {...clickable(go)}>
        {portrait ? <img src={portrait} alt="" draggable={false} /> : <User />}
      </button>
      <div className="cn-fence-body">
        <button type="button" className="cn-fence-title" {...clickable(go)}>{person.name}</button>
        {department && <div className="cn-fence-facts"><span className="cn-fence-kind"><User />{department}</span></div>}
        {born && <Line label={uiText('person.born')}>{born}</Line>}
        {person.deathday && <Line label={uiText('person.died')}>{formatDate(person.deathday)}</Line>}
        {known.length > 0 && (
          <Line label={uiText('person.knownForTitle')}>
            {known.map((credit, index) => (
              <React.Fragment key={`${credit.media}:${credit.id}`}>
                {index > 0 && ', '}
                <button type="button" className="cn-fence-link" {...clickable((event) => open(routeOf(credit), event))}>{credit.title}</button>
              </React.Fragment>
            ))}
          </Line>
        )}
        {person.biography && <p className="cn-fence-overview">{person.biography}</p>}
        <div className="cn-fence-actions"><Button icon={<External />} onClick={go}>{uiText('fence.open')}</Button></div>
      </div>
    </div>
  )
}

function FencePerson({ id, query, style }: { id: number | null; query: string; style: FenceStyle }): ReactElement | null {
  const store = useStoreData()
  const ready = store.credential === 'ok'
  const found = useAsync<number | null>(id === null && ready ? `fence-person:${query}:${store.settings.includeAdult}` : null, async () => toPersonResults(await store.tmdb.get('search/multi', { query, include_adult: store.settings.includeAdult }))[0]?.id ?? null)
  const personId = id ?? (found.status === 'ready' ? found.value : null)
  const person = useAsync<PersonDetail | null>(personId !== null && ready ? `person/${personId}` : null, async () => toPerson(await store.tmdb.get(`person/${personId}`, personQuery())))
  if (id === null && (found.status !== 'ready' || found.value === null)) return <Failure state={found} query={query} />
  if (person.status !== 'ready' || !person.value) return <Failure state={person} query={query || `person/${id}`} />
  return <PersonView person={person.value} style={style} />
}

// ---- lists ---------------------------------------------------------------

function Many({ style, children }: { style: FenceStyle; children: ReactNode }): ReactElement {
  return <div className={`cn-fence-many ${style}`}>{children}</div>
}

function MyList({ media, style, details, limit }: { media: Media | null; style: FenceStyle; details: readonly FenceDetail[]; limit: number | null }): ReactElement {
  const store = useStoreData()
  const entries = store.state.myList.filter((entry) => !media || entry.media === media).slice(0, limit ?? undefined)
  if (!entries.length) return <Note>{uiText('myList.empty')}</Note>
  return (
    <Many style={style}>
      {entries.map((entry) => {
        const key = `${entry.media}:${entry.id}`
        if (style === 'inline') return <TitleChip key={key} card={entry} />
        if (style === 'poster') return <PosterCard key={key} title={entry} />
        return <TitleDetailCard key={key} card={entry} details={details} />
      })}
    </Many>
  )
}

// ---- block ---------------------------------------------------------------

function Content({ fence }: { fence: CinemaFence }): ReactElement | null {
  const target = fence.target!
  switch (target.kind) {
    case 'title': return <FenceTitle titleRef={target.ref} style={fence.style} details={fence.details} />
    case 'episode': return <FenceEpisode titleRef={target.ref} season={target.season} episode={target.episode} style={fence.style} />
    case 'person': return <FencePerson id={target.id} query={target.query} style={fence.style} />
    case 'myList': return <MyList media={target.media} style={fence.style} details={fence.details} limit={fence.limit} />
    case 'titles': return (
      <Many style={fence.style}>
        {target.refs.slice(0, fence.limit ?? undefined).map((ref, index) => <FenceTitle key={`${index}:${refLabel(ref)}`} titleRef={ref} style={fence.style} details={fence.details} />)}
      </Many>
    )
  }
}

export function CinemaFenceView({ code }: { code: string }): ReactElement {
  const store = useStoreData()
  const fence = React.useMemo(() => parseCinemaFence(code), [code])
  if (!fence.target) return <Note>{uiText('fence.empty')}</Note>
  const needsTmdb = fence.target.kind !== 'myList' || fence.style === 'card'
  if (needsTmdb && store.credential !== 'ok') {
    if (store.credential === 'checking') return <div className="cn-fence-loading" aria-busy="true" />
    return <Note action={<Button onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.open')}</Button>}>{store.credential === 'unreadable' ? uiText('credential.unreadable') : uiText('error.NO_CREDENTIAL')}</Note>
  }
  const inline = fence.style === 'inline'
  return (
    <div className={`cn-fence-block${inline ? ' inline' : ''}`}>
      <Content fence={fence} />
      {!inline && <Attribution />}
    </div>
  )
}

/** Registers ```cinema```; returns the unregister fn. */
export function registerCinemaFence(): () => void {
  return api.markdown.registerCodeBlockRenderer('cinema', (code, el) => {
    el.classList.add('cn-fence')
    return api.ui.renderReact(el, <CinemaFenceView code={code} />)
  }, { examples: codeBlockExamples.cinema })
}
