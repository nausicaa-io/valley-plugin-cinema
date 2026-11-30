import type { ReactElement } from 'react'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { useImageState } from '../data/images'
import { episodeFile, type LocalItem } from '../model/library'
import { detailQuery, toDetail, toEpisodes, type Episode, type Media, type Person, type TitleDetail } from '../model/tmdb'
import { currentStore, type CinemaStore } from '../data/store'
import { useHoverPrefetch } from '../data/prefetch'
import { derived, isNewTab, lazyMemo, sameList, useStoreValue, useTmdbValue } from './hooks'
import { formatDate } from './format'
import { Attribution, Button, Empty, Hero, HeroSkeleton, ListButton, LoadingCards, PersonArt, PosterCard, Rating, Shelf, SkeletonLine, fileLabel, playFile } from './parts'
import { Check, Film, Folder, Play, Question } from './icons'

/** A title page's shape while its details load: banner, facts and the cast row. */
export function TitleSkeleton(): ReactElement {
  return (
    <>
      <HeroSkeleton />
      <div className="cn-body" aria-busy="true">
        <div className="cn-facts">
          {[0, 1, 2].map((index) => <div key={index} className="cn-fact"><SkeletonLine width={70} height={10} /><SkeletonLine width={130} height={13} /></div>)}
        </div>
        <Shelf title=" "><LoadingCards /></Shelf>
      </div>
    </>
  )
}

/** A title's details from its TMDB answer, made once per answer and region; NOT_FOUND when it is not a title. */
export function titleDetail(raw: unknown, media: Media, region: string): TitleDetail {
  const value = derived(raw, `detail:${media}:${region}`, () => toDetail(raw, media, region))
  if (!value) throw Object.assign(new Error('Not a title'), { code: 'NOT_FOUND' })
  return value
}

export function formatRuntime(minutes: number | null): string {
  if (!minutes) return ''
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? uiText('title.runtimeHours', { hours, minutes: rest }) : uiText('title.runtimeMinutes', { minutes })
}

const PersonCard = lazyMemo(function PersonCard({ person }: { person: Person }): ReactElement {
  const store = currentStore()
  const hover = useHoverPrefetch()
  const open = (event: React.MouseEvent): void => store.go({ page: 'person', id: person.id }, { newTab: isNewTab(event) })
  return (
    <button type="button" className="cn-person" onClick={open} onAuxClick={(event) => { if (event.button === 1) open(event) }} onPointerEnter={(event) => hover.enter(event, { page: 'person', id: person.id })} onPointerLeave={hover.leave} title={person.name}>
      <PersonArt profile={person.profile} name={person.name} />
      <span className="cn-person-name">{person.name}</span>
      {person.role && <span className="cn-person-role">{person.role}</span>}
    </button>
  )
})

/** Episode rows' shape while a season loads (30 Nov: no spinner, nothing moves when they arrive). */
export function EpisodeSkeletons({ count }: { count: number }): ReactElement {
  return (
    <div className="cn-episodes" aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="cn-episode cn-episode-loading" aria-hidden="true">
          <span className="cn-episode-art cn-pending" />
          <span className="cn-episode-body">
            <SkeletonLine width="min(260px, 70%)" height={14} />
            <SkeletonLine width="min(420px, 95%)" height={11} />
            <SkeletonLine width="min(340px, 80%)" height={11} />
          </span>
        </div>
      ))}
    </div>
  )
}

/** One episode: a click opens its page; the play button on the still plays the library's file. */
export const EpisodeRow = lazyMemo(function EpisodeRow({ showId, episode, local, current = false }: { showId: number; episode: Episode; local: LocalItem | undefined; current?: boolean }): ReactElement {
  const store = currentStore()
  const { url: still, pending, ref } = useImageState({ tmdb: episode.still, size: 'w300' }, { lazy: true })
  const file = episodeFile(local, episode.season, episode.episode)
  const open = (event: React.MouseEvent | React.KeyboardEvent): void => store.go({ page: 'episode', id: showId, season: episode.season, episode: episode.episode }, { newTab: 'button' in event ? isNewTab(event) : false })
  return (
    <div
      role="button"
      tabIndex={0}
      className={`cn-episode${current ? ' current' : ''}`}
      onClick={open}
      onAuxClick={(event) => { if (event.button === 1) open(event) }}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(event) } }}
      aria-current={current || undefined}
    >
      <span ref={ref} className={`cn-episode-art${pending ? ' cn-pending' : ''}`}>
        {still ? <img src={still} alt="" draggable={false} decoding="async" /> : pending ? null : <span className="cn-episode-number">{episode.episode}</span>}
        {file && (
          <button type="button" className="cn-episode-play" title={uiText('title.playEpisode', { name: fileLabel(file) })} aria-label={uiText('title.playEpisode', { name: fileLabel(file) })} onClick={(event) => { event.stopPropagation(); playFile(file, event) }}>
            <Play />
          </button>
        )}
      </span>
      <span className="cn-episode-body">
        <span className="cn-episode-head">
          <span className="cn-episode-title">{episode.episode}. {episode.name || uiText('title.episode', { number: episode.episode })}</span>
          {episode.airDate && <span className="cn-episode-meta">{formatDate(episode.airDate)}</span>}
          {episode.runtime ? <span className="cn-episode-meta">{formatRuntime(episode.runtime)}</span> : null}
          {file && <span className="cn-pill">{uiText('title.inLibrary')}</span>}
        </span>
        {episode.overview && <span className="cn-episode-overview">{episode.overview}</span>}
      </span>
    </div>
  )
})

function Seasons({ detail, local }: { detail: TitleDetail; local: LocalItem | undefined }): ReactElement | null {
  const { SelectField } = api.ui.settings
  const firstLocal = local?.files.find((file) => file.season !== null)?.season
  const initial = detail.seasons.find((season) => season.number === firstLocal)?.number ?? detail.seasons[0]?.number ?? 1
  const [season, setSeason] = React.useState(initial)
  const episodes = useTmdbValue(`tv/${detail.id}/season/${season}`, `tv/${detail.id}/season/${season}`, undefined, (raw) => derived(raw, 'episodes', () => toEpisodes(raw)))
  if (!detail.seasons.length) return null
  const localSeasons = new Set(local?.files.map((file) => file.season) ?? [])
  return (
    <section className="cn-section">
      <div className="cn-section-head">
        <h2 className="cn-section-title">{uiText('title.episodes')}</h2>
        <div className="cn-season-picker">
          <SelectField
            value={String(season)}
            ariaLabel={uiText('title.season')}
            options={detail.seasons.map((entry) => ({
              value: String(entry.number),
              label: entry.name || uiText('title.seasonNumber', { number: entry.number }),
              description: [plural('local.episodes', entry.episodeCount), localSeasons.has(entry.number) ? uiText('title.inLibrary') : ''].filter(Boolean).join(' · ')
            }))}
            onChange={(value) => setSeason(Number(value))}
          />
        </div>
      </div>
      {episodes.status === 'loading' && <EpisodeSkeletons count={Math.min(Math.max(detail.seasons.find((entry) => entry.number === season)?.episodeCount ?? 3, 1), 4)} />}
      {episodes.status === 'error' && <p className="cn-muted">{uiText('error.generic')}</p>}
      {episodes.status === 'ready' && <div className="cn-episodes">{episodes.value.map((episode) => <EpisodeRow key={episode.episode} showId={detail.id} episode={episode} local={local} />)}</div>}
    </section>
  )
}

function LocalFiles({ item }: { item: LocalItem }): ReactElement {
  const store = currentStore()
  return (
    <section className="cn-section">
      <div className="cn-section-head">
        <h2 className="cn-section-title">{uiText('title.yourFiles')}</h2>
        <button type="button" className="cn-link" onClick={(event) => store.go({ page: 'local', key: item.key }, { newTab: isNewTab(event) })}><Question />{uiText('local.wrongMatch')}</button>
      </div>
      <div className="cn-files">
        {item.files.map((file) => (
          <div key={file.path} className="cn-file">
            <button type="button" className="cn-file-play" onClick={(event) => playFile(file, event)} title={uiText('title.play')} aria-label={uiText('title.playEpisode', { name: fileLabel(file) })}><Play /></button>
            <span className="cn-file-name" title={file.path}>{fileLabel(file)}</span>
            <button type="button" className="cn-file-reveal" onClick={() => api.workspace.revealInFiles(file.path)} title={uiText('menu.revealInFiles')} aria-label={uiText('menu.revealInFiles')}><Folder /></button>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Directors (films) or creators (series) as links to their pages; a name TMDB gives no id for stays text. */
function creatorLinks(value: TitleDetail, store: CinemaStore): ReactElement[] {
  const people = value.media === 'tv' ? value.creatorPeople : value.crew.filter((person) => person.job === 'Director')
  return value.creators.map((name, index) => {
    const person = people.find((entry) => entry.name === name)
    return (
      <React.Fragment key={name}>
        {index > 0 && ', '}
        {person ? <button type="button" className="cn-name-link" onClick={(event) => store.go({ page: 'person', id: person.id }, { newTab: isNewTab(event) })}>{name}</button> : name}
      </React.Fragment>
    )
  })
}

/** A film or series: banner, facts, the library's files, seasons and episodes, cast and similar titles. */
export function TitlePage({ media, id, onTitle }: { media: Media; id: number; onTitle: (title: string) => void }): ReactElement {
  const store = currentStore()
  const [region, credential, local] = useStoreValue((value) => [value.settings.region, value.credential, value.localFor(media, id)] as const, sameList)
  const detail = useTmdbValue(credential === 'ok' ? `${media}/${id}|${region}` : null, `${media}/${id}`, detailQuery(media), (raw) => titleDetail(raw, media, region))
  React.useEffect(() => {
    if (detail.status !== 'ready') return
    onTitle(detail.value.title)
    store.remember(`${media}:${id}`, detail.value)
  }, [detail])
  if (credential !== 'ok') return <div className="cn-body"><Empty title={uiText('credential.title')}>{uiText('credential.description')}</Empty></div>
  if (detail.status === 'loading') return <TitleSkeleton />
  if (detail.status === 'error') return <div className="cn-body"><Empty title={uiText('error.title')}>{detail.code === 'NOT_FOUND' ? uiText('error.NOT_FOUND') : uiText('error.generic')}</Empty></div>
  const value = detail.value
  const firstFile = local?.files[0]
  const facts = (
    <>
      {value.year && <span>{value.year}</span>}
      {media === 'movie' && value.runtime ? <span>{formatRuntime(value.runtime)}</span> : null}
      {media === 'tv' && value.seasons.length ? <span>{plural('title.seasons', value.seasons.length)}</span> : null}
      {value.certification && <span className="cn-cert">{value.certification}</span>}
      <Rating value={value.rating} />
      {local && <span className="cn-pill"><Check />{uiText('title.inLibrary')}</span>}
    </>
  )
  const details: Array<[string, string]> = [
    [media === 'tv' ? uiText('title.createdBy') : uiText('title.directedBy'), ''],
    [uiText('title.genres'), value.genres.map((genre) => genre.name).join(', ')],
    [uiText('title.originalTitle'), value.originalTitle !== value.title ? value.originalTitle : ''],
    [uiText('title.status'), value.status]
  ]
  return (
    <>
      <Hero
        backdrop={value.backdrop}
        title={value.title}
        tagline={value.tagline}
        kind={media}
        facts={facts}
        overview={value.overview}
        actions={(
          <>
            {firstFile && <Button primary icon={<Play />} onClick={(event) => playFile(firstFile, event)}>{media === 'tv' ? uiText('title.playEpisode', { name: fileLabel(firstFile) }) : uiText('title.play')}</Button>}
            <ListButton title={value} />
            {value.trailer && <Button icon={<Film />} onClick={() => store.playTrailer(value.trailer!, value.title)}>{uiText('properties.trailer')}</Button>}
          </>
        )}
      />
      <div className="cn-body">
        <dl className="cn-facts">
          {value.creators.length > 0 && (
            <div className="cn-fact">
              <dt>{media === 'tv' ? uiText('title.createdBy') : uiText('title.directedBy')}</dt>
              <dd>{creatorLinks(value, store)}</dd>
            </div>
          )}
          {details.filter(([, text]) => text).map(([term, text]) => (
            <div key={term} className="cn-fact"><dt>{term}</dt><dd>{text}</dd></div>
          ))}
        </dl>
        {local && media === 'movie' && <LocalFiles item={local} />}
        {media === 'tv' && <Seasons detail={value} local={local} />}
        {local && media === 'tv' && <LocalFiles item={local} />}
        <Shelf title={uiText('title.cast')} empty={!value.cast.length}>{value.cast.slice(0, 20).map((person) => <PersonCard key={`${person.id}:${person.role}`} person={person} />)}</Shelf>
        <Shelf title={uiText('title.similar')} empty={!value.similar.length}>{value.similar.map((card) => <PosterCard key={`${card.media}:${card.id}`} title={card} />)}</Shelf>
        <Attribution />
      </div>
    </>
  )
}
