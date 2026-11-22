import type { ReactElement, MouseEvent as ReactMouseEvent } from 'react'
import { React } from '../runtime'
import { uiText } from '../localization'
import { useImage } from '../data/images'
import { episodeFile } from '../model/library'
import { detailQuery, episodeQuery, toDetail, toEpisodeDetail, toEpisodes, type CrewMember } from '../model/tmdb'
import { isNewTab, useAsync, useStore } from './hooks'
import { Attribution, Button, Empty, Hero, ListButton, LoadingCards, Rating, Shelf, fileLabel, playFile, routeOf } from './parts'
import { EpisodeRow, formatRuntime } from './TitlePage'
import { episodeCode, formatDate } from './format'
import { ChevronLeft, ChevronRight, Film, Play, Tv } from './icons'

function PersonChip({ id, name, role, profile }: { id: number; name: string; role: string; profile: string | null }): ReactElement {
  const store = useStore()
  const url = useImage({ tmdb: profile, size: 'w185' })
  const open = (event: ReactMouseEvent): void => store.go({ page: 'person', id }, { newTab: isNewTab(event) })
  return (
    <button type="button" className="cn-person" onClick={open} onAuxClick={(event) => { if (event.button === 1) open(event) }} title={name}>
      <span className="cn-person-art">{url ? <img src={url} alt="" draggable={false} /> : <span>{name.slice(0, 1)}</span>}</span>
      <span className="cn-person-name">{name}</span>
      {role && <span className="cn-person-role">{role}</span>}
    </button>
  )
}

function Still({ path }: { path: string }): ReactElement {
  const url = useImage({ tmdb: path, size: 'w780' })
  return <span className="cn-still">{url ? <img src={url} alt="" draggable={false} /> : null}</span>
}

/** Key crew of an episode (director, writers), one entry per person with all their jobs. */
export function episodeCrew(crew: readonly CrewMember[]): Array<{ id: number; name: string; role: string; profile: string | null }> {
  const people = new Map<number, { id: number; name: string; jobs: string[]; profile: string | null }>()
  for (const person of crew) {
    if (!['Directing', 'Writing', 'Camera', 'Editing', 'Sound'].includes(person.department)) continue
    const known = people.get(person.id)
    if (known) { if (person.job && !known.jobs.includes(person.job)) known.jobs.push(person.job) } else people.set(person.id, { id: person.id, name: person.name, jobs: person.job ? [person.job] : [], profile: person.profile })
  }
  const rank = (jobs: string[]): number => (jobs.includes('Director') ? 0 : jobs.some((job) => /writer|teleplay|story|screenplay/i.test(job)) ? 1 : 2)
  return [...people.values()].sort((a, b) => rank(a.jobs) - rank(b.jobs)).map(({ id, name, jobs, profile }) => ({ id, name, role: jobs.join(', '), profile }))
}

/** One episode: its still as the banner, facts, play, guest stars, crew, stills and the rest of its season with previous and next. */
export function EpisodePage({ showId, season, episode, onTitle }: { showId: number; season: number; episode: number; onTitle: (title: string) => void }): ReactElement {
  const store = useStore()
  const region = store.settings.region
  const ready = store.credential === 'ok'
  const show = useAsync(ready ? `tv/${showId}|${region}` : null, async () => toDetail(await store.tmdb.get(`tv/${showId}`, detailQuery('tv')), 'tv', region))
  const detail = useAsync(ready ? `tv/${showId}/season/${season}/episode/${episode}` : null, async () => {
    const value = toEpisodeDetail(await store.tmdb.get(`tv/${showId}/season/${season}/episode/${episode}`, episodeQuery()), showId)
    if (!value) throw Object.assign(new Error('Not an episode'), { code: 'NOT_FOUND' })
    return value
  })
  const seasonEpisodes = useAsync(ready ? `tv/${showId}/season/${season}` : null, async () => toEpisodes(await store.tmdb.get(`tv/${showId}/season/${season}`)))
  const showTitle = show.status === 'ready' ? show.value?.title ?? '' : ''
  React.useEffect(() => {
    if (detail.status !== 'ready') return
    onTitle(`${showTitle ? `${showTitle} · ` : ''}${episodeCode(season, episode)}`)
    store.remember(`episode:${showId}:${season}:${episode}`, detail.value)
  }, [detail, showTitle])
  if (!ready) return <div className="cn-body"><Empty title={uiText('credential.title')}>{uiText('credential.description')}</Empty></div>
  if (detail.status === 'loading') return <div className="cn-body"><Shelf title=" "><LoadingCards /></Shelf></div>
  if (detail.status === 'error') return <div className="cn-body"><Empty title={uiText('error.title')}>{detail.code === 'NOT_FOUND' ? uiText('error.NOT_FOUND') : uiText('error.generic')}</Empty></div>
  const value = detail.value
  const local = store.localFor('tv', showId)
  const file = episodeFile(local, season, episode)
  const list = seasonEpisodes.status === 'ready' ? seasonEpisodes.value : []
  const index = list.findIndex((entry) => entry.episode === episode)
  const previous = index > 0 ? list[index - 1] : null
  const next = index >= 0 && index < list.length - 1 ? list[index + 1] : null
  const go = (target: { season: number; episode: number }) => (event: ReactMouseEvent): void => store.go({ page: 'episode', id: showId, season: target.season, episode: target.episode }, { newTab: isNewTab(event) })
  const showRoute = { media: 'tv' as const, id: showId }
  const crew = episodeCrew(value.crew)
  const stills = value.stills.filter((path) => path !== value.still)
  return (
    <>
      <Hero
        backdrop={value.still ?? (show.status === 'ready' ? show.value?.backdrop ?? null : null)}
        title={value.name || uiText('title.episode', { number: episode })}
        tagline={showTitle ? `${showTitle} · ${uiText('title.seasonNumber', { number: season })} · ${uiText('title.episode', { number: episode })}` : episodeCode(season, episode)}
        kind="tv"
        overview={value.overview}
        facts={(
          <>
            {value.airDate && <span>{formatDate(value.airDate)}</span>}
            {value.runtime ? <span>{formatRuntime(value.runtime)}</span> : null}
            <Rating value={value.rating} />
            {file && <span className="cn-pill">{uiText('title.inLibrary')}</span>}
          </>
        )}
        actions={(
          <>
            {file && <Button primary icon={<Play />} onClick={(event) => playFile(file, event)}>{uiText('title.playEpisode', { name: fileLabel(file) })}</Button>}
            <Button icon={<Tv />} onClick={(event) => store.go(routeOf(showRoute), { newTab: isNewTab(event) })}>{showTitle || uiText('media.tv')}</Button>
            {value.trailer && <Button icon={<Film />} onClick={() => store.playTrailer(value.trailer!, value.name)}>{uiText('properties.trailer')}</Button>}
            {show.status === 'ready' && show.value && <ListButton title={show.value} />}
          </>
        )}
      />
      <div className="cn-body">
        <div className="cn-episode-nav">
          <button type="button" className="cn-link" disabled={!previous} onClick={previous ? go(previous) : undefined}><ChevronLeft />{previous ? `${episodeCode(previous.season, previous.episode)} · ${previous.name}` : uiText('episode.first')}</button>
          <button type="button" className="cn-link" disabled={!next} onClick={next ? go(next) : undefined}>{next ? `${episodeCode(next.season, next.episode)} · ${next.name}` : uiText('episode.last')}<ChevronRight /></button>
        </div>
        <Shelf title={uiText('episode.guestStars')} empty={!value.guestStars.length}>{value.guestStars.map((person) => <PersonChip key={`${person.id}:${person.role}`} {...person} />)}</Shelf>
        <Shelf title={uiText('episode.crew')} empty={!crew.length}>{crew.map((person) => <PersonChip key={person.id} {...person} />)}</Shelf>
        <Shelf title={uiText('episode.stills')} empty={!stills.length}>{stills.map((path) => <Still key={path} path={path} />)}</Shelf>
        {list.length > 0 && (
          <section className="cn-section">
            <h2 className="cn-section-title">{uiText('title.seasonNumber', { number: season })}</h2>
            <div className="cn-episodes">{list.map((entry) => <EpisodeRow key={entry.episode} showId={showId} episode={entry} local={local} current={entry.episode === episode} />)}</div>
          </section>
        )}
        <Attribution />
      </div>
    </>
  )
}

