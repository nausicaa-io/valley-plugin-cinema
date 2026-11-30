import type { ReactElement } from 'react'
import { React } from '../runtime'
import { uiText } from '../localization'
import { useImageState } from '../data/images'
import { ageOn, knownForCredits, personQuery, toPerson, type PersonCredit, type PersonDetail } from '../model/tmdb'
import { currentStore } from '../data/store'
import { derived, sameList, useStoreValue, useTmdbValue } from './hooks'
import { Attribution, Empty, Grid, LoadingCards, PosterCard, Shelf, SkeletonLine } from './parts'
import { departmentLabel, formatDate } from './format'

const roleText = (credit: PersonCredit): string => [credit.year, credit.roles.slice(0, 2).join(', ')].filter(Boolean).join(' · ')

export function lifeLine(person: PersonDetail, today = new Date().toISOString().slice(0, 10)): string {
  const age = ageOn(person.birthday, person.deathday || today)
  if (person.deathday) return uiText('person.lived', { born: formatDate(person.birthday), died: formatDate(person.deathday), age: age ?? '?' })
  if (person.birthday) return age === null ? formatDate(person.birthday) : uiText('person.bornAge', { born: formatDate(person.birthday), age })
  return ''
}

function Biography({ text }: { text: string }): ReactElement | null {
  const [open, setOpen] = React.useState(false)
  if (!text) return null
  const long = text.length > 420
  return (
    <div className="cn-bio">
      <p className={`cn-bio-text${open || !long ? '' : ' folded'}`}>{text}</p>
      {long && <button type="button" className="cn-link" onClick={() => setOpen((value) => !value)}>{open ? uiText('properties.showLess') : uiText('properties.readMore')}</button>}
    </div>
  )
}

function Filmography({ credits, title }: { credits: PersonCredit[]; title: string }): ReactElement | null {
  const [limit, setLimit] = React.useState(36)
  if (!credits.length) return null
  return (
    <section className="cn-section">
      <h2 className="cn-section-title">{title} <span className="cn-count">{credits.length}</span></h2>
      <Grid>{credits.slice(0, limit).map((credit) => <PosterCard key={`${credit.media}:${credit.id}`} title={credit} subtitle={roleText(credit)} />)}</Grid>
      {credits.length > limit && <div className="cn-more"><button type="button" className="cn-button" onClick={() => setLimit((value) => value + 36)}><span>{uiText('grid.more')}</span></button></div>}
    </section>
  )
}

/** A person: portrait, facts and biography, what they are known for, then everything they acted in and worked on. */
/** A person page's shape while it loads (30 Nov): portrait, name, facts and biography lines, then a row of cards. */
function PersonSkeleton(): ReactElement {
  return (
    <>
      <section className="cn-person-header" aria-busy="true">
        <div className="cn-person-header-body">
          <span className="cn-person-portrait cn-pending" />
          <div className="cn-person-intro cn-person-intro-skeleton">
            <SkeletonLine width={90} height={11} />
            <SkeletonLine width="min(300px, 80%)" height={34} />
            <SkeletonLine width={220} height={12} />
            {['96%', '100%', '92%', '98%', '60%'].map((width, index) => <SkeletonLine key={index} width={width} height={12} />)}
          </div>
        </div>
      </section>
      <div className="cn-body"><Shelf title=" "><LoadingCards /></Shelf></div>
    </>
  )
}

/** A person from their TMDB answer, made once per answer; NOT_FOUND when it is not a person. */
export function personDetail(raw: unknown): PersonDetail {
  const value = derived(raw, 'person', () => toPerson(raw))
  if (!value) throw Object.assign(new Error('Not a person'), { code: 'NOT_FOUND' })
  return value
}

export function PersonPage({ id, onTitle }: { id: number; onTitle: (title: string) => void }): ReactElement {
  const store = currentStore()
  // The library and matches decide the "From your library" shelf.
  const [credential] = useStoreValue((value) => [value.credential, value.library, value.state.matches] as const, sameList)
  const person = useTmdbValue(credential === 'ok' ? `person/${id}` : null, `person/${id}`, personQuery(), personDetail)
  React.useEffect(() => {
    if (person.status !== 'ready') return
    onTitle(person.value.name)
    store.remember(`person:${id}`, person.value)
  }, [person])
  const { url: portrait, pending: portraitPending } = useImageState(person.status === 'ready' ? { tmdb: person.value.profile, size: 'w500' } : null)
  if (credential !== 'ok') return <div className="cn-body"><Empty title={uiText('credential.title')}>{uiText('credential.description')}</Empty></div>
  if (person.status === 'loading') return <PersonSkeleton />
  if (person.status === 'error') return <div className="cn-body"><Empty title={uiText('error.title')}>{person.code === 'NOT_FOUND' ? uiText('error.NOT_FOUND') : uiText('error.generic')}</Empty></div>
  const value = person.value
  const known = knownForCredits(value)
  const crewTitle = uiText('person.crew')
  const inLibrary = [...value.acting, ...value.crew].filter((credit, index, all) => store.localFor(credit.media, credit.id) && all.findIndex((other) => other.media === credit.media && other.id === credit.id) === index)
  return (
    <>
      <section className="cn-person-header">
        <div className="cn-person-header-body">
          <span className={`cn-person-portrait${portraitPending ? ' cn-pending' : ''}`}>{portrait ? <img src={portrait} alt="" draggable={false} decoding="async" /> : portraitPending ? null : <span>{value.name.slice(0, 1)}</span>}</span>
          <div className="cn-person-intro">
            {value.knownFor && <span className="cn-hero-kind">{departmentLabel(value.knownFor)}</span>}
            <h1 className="cn-hero-title">{value.name}</h1>
            <div className="cn-hero-facts">
              {lifeLine(value) && <span>{lifeLine(value)}</span>}
              {value.placeOfBirth && <span>{value.placeOfBirth}</span>}
              <span>{uiText('person.credits', { count: value.acting.length + value.crew.length })}</span>
            </div>
            <Biography text={value.biography} />
          </div>
        </div>
      </section>
      <div className="cn-body">
        <Shelf title={uiText('person.knownForTitle')} empty={!known.length}>{known.map((credit) => <PosterCard key={`${credit.media}:${credit.id}`} title={credit} subtitle={roleText(credit)} />)}</Shelf>
        <Shelf title={uiText('shelf.fromLibrary')} empty={!inLibrary.length}>{inLibrary.map((credit) => <PosterCard key={`${credit.media}:${credit.id}`} title={credit} subtitle={roleText(credit)} />)}</Shelf>
        <Filmography credits={value.acting.filter((credit) => credit.media === 'movie')} title={uiText('nav.movies')} />
        <Filmography credits={value.acting.filter((credit) => credit.media === 'tv')} title={uiText('nav.series')} />
        <Filmography credits={value.crew} title={crewTitle} />
        <Attribution />
      </div>
    </>
  )
}
