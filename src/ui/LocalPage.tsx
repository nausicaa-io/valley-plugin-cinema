import type { ReactElement } from 'react'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { useImage } from '../data/images'
import { toPage, type TitleCard } from '../model/tmdb'
import { currentStore } from '../data/store'
import { sameList, useAsync, useStoreValue } from './hooks'
import { Button, Empty, Hero, fileLabel, playFile, routeOf } from './parts'
import { Check, Folder, Play, Search, X } from './icons'

function Candidate({ card, chosen, onPick }: { card: TitleCard; chosen: boolean; onPick: () => void }): ReactElement {
  const url = useImage({ tmdb: card.poster, size: 'w92' })
  return (
    <button type="button" className={`cn-candidate${chosen ? ' chosen' : ''}`} onClick={onPick}>
      <span className="cn-candidate-art">{url ? <img src={url} alt="" draggable={false} /> : null}</span>
      <span className="cn-candidate-body">
        <span className="cn-candidate-title">{card.title}{card.year ? ` (${card.year})` : ''}</span>
        {card.overview && <span className="cn-candidate-overview">{card.overview}</span>}
      </span>
      {chosen && <span className="cn-candidate-check"><Check /></span>}
    </button>
  )
}

/**
 * A library title as Cinema found it on disk: its files, and Identify, which
 * searches TMDB so the user can say which film or series it is.
 */
export function LocalPage({ itemKey, instanceId }: { itemKey: string; instanceId: string }): ReactElement {
  const store = currentStore()
  const [item, match, credential, includeAdult] = useStoreValue((value) => {
    const found = value.library.byKey.get(itemKey)
    return [found, found ? value.match(found) : undefined, value.credential, value.settings.includeAdult] as const
  }, sameList)
  const [draft, setDraft] = React.useState(item?.title ?? '')
  const [query, setQuery] = React.useState(item?.title ?? '')
  const kind = item?.kind ?? 'movie'
  const results = useAsync(item && credential === 'ok' && query.trim() ? `identify:${kind}:${query}` : null, async () => toPage(await store.tmdb.get(`search/${kind}`, { query: query.trim(), include_adult: includeAdult }), kind).results.slice(0, 12))
  if (!item) return <div className="cn-body"><Empty title={uiText('local.missing')} /></div>
  const pick = (card: TitleCard): void => {
    store.identify(item, card)
    store.navigation.replace(instanceId, routeOf(card))
  }
  return (
    <>
      <Hero
        backdrop={match?.backdrop ?? null}
        localArt={item.poster}
        title={item.title}
        kind={item.kind}
        facts={<>{item.year && <span>{item.year}</span>}<span>{item.kind === 'tv' ? plural('local.episodes', item.files.length) : uiText('media.movie')}</span>{match === null && <span className="cn-pill">{uiText('local.unmatched')}</span>}</>}
        actions={<Button primary icon={<Play />} onClick={(event) => playFile(item.files[0], event)}>{uiText('title.play')}</Button>}
      />
      <div className="cn-body">
        <section className="cn-section">
          <h2 className="cn-section-title">{uiText('title.yourFiles')}</h2>
          <div className="cn-files">
            {item.files.map((file) => (
              <div key={file.path} className="cn-file">
                <button type="button" className="cn-file-play" onClick={(event) => playFile(file, event)} aria-label={uiText('title.playEpisode', { name: fileLabel(file) })}><Play /></button>
                <span className="cn-file-name" title={file.path}>{fileLabel(file)}</span>
                <button type="button" className="cn-file-reveal" onClick={() => api.workspace.revealInFiles(file.path)} title={uiText('menu.revealInFiles')} aria-label={uiText('menu.revealInFiles')}><Folder /></button>
              </div>
            ))}
          </div>
        </section>
        <section className="cn-section">
          <div className="cn-section-head">
            <h2 className="cn-section-title">{uiText('local.identify')}</h2>
            {match && <button type="button" className="cn-link" onClick={() => store.identify(item, null)}><X />{uiText('local.clearMatch')}</button>}
          </div>
          <p className="cn-muted">{match ? uiText('local.identifiedAs', { title: match.title, year: match.year }) : uiText('local.identifyHint')}</p>
          {store.credential !== 'ok' ? (
            <div className="cn-actions"><Button onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.open')}</Button></div>
          ) : (
            <>
              <div className="cn-identify-search">
                <div className="search-field">
                  <Search className="search-field-icon" />
                  <input className="search-field-input" value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') setQuery(draft) }} aria-label={uiText('local.identifySearch')} placeholder={uiText('local.identifySearch')} />
                </div>
                <Button icon={<Search />} onClick={() => setQuery(draft)}>{uiText('local.search')}</Button>
              </div>
              {results.status === 'loading' && <api.ui.ContentLoader compact label={uiText('grid.loading')} />}
              {results.status === 'error' && <p className="cn-muted">{uiText('error.generic')}</p>}
              {results.status === 'ready' && (results.value.length
                ? <div className="cn-candidates">{results.value.map((card) => <Candidate key={card.id} card={card} chosen={match?.id === card.id && match.media === card.media} onPick={() => pick(card)} />)}</div>
                : <p className="cn-muted">{uiText('search.none')}</p>)}
            </>
          )}
        </section>
      </div>
    </>
  )
}
