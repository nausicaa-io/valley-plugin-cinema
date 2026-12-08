import type { ReactElement } from 'react'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { currentStore, type CinemaStore } from '../data/store'
import { detailQuery, toDetail, toPage, type TitleCard } from '../model/tmdb'
import { titleAndYear } from '../model/filename'
import { LANGUAGES } from '../model/downloads'
import type { FileInfo, SavedTitle } from '../model/state'
import type { LocalFile, LocalItem } from '../model/library'
import { useImage } from '../data/images'
import { useAsync, useStoreValue, useTmdbValue } from './hooks'
import { Button, fileLabel, playFile } from './parts'
import { formatSize, languageName } from './format'
import { Check, Film, Folder, Paperclip, Play, Search, Settings, Tag } from './icons'

type Details = Omit<FileInfo, 'title'>
const EMPTY_DETAILS: Details = { language: '', subtitles: '', note: '' }

function languageOptions(none: string, extra?: string): Array<{ value: string; label: string }> {
  const codes = [...LANGUAGES, ...(extra && !(LANGUAGES as readonly string[]).includes(extra) ? [extra] : [])]
  const named = codes.map((code) => ({ value: code, label: languageName(code) })).sort((a, b) => a.label.localeCompare(b.label, api.ui.language()))
  return [{ value: '', label: none }, ...named]
}

/** Audio language · subtitles · note, for a file row and a Play menu entry. */
export function detailsText(info: Details | undefined): string {
  if (!info) return ''
  return [
    info.language ? languageName(info.language) : '',
    info.subtitles ? uiText('downloads.subtitlesIn', { language: languageName(info.subtitles) }) : '',
    info.note
  ].filter(Boolean).join(' · ')
}

/** The language, subtitle and note fields of one file. */
function DetailsFields({ value, onChange, original }: { value: Details; onChange: (next: Details) => void; original?: string }): ReactElement {
  const { SelectField, TextField } = api.ui.settings
  return (
    <div className="cn-details-fields">
      <label className="cn-field">
        <span className="cn-field-label">{uiText('downloads.language')}</span>
        <SelectField value={value.language} options={languageOptions(uiText('downloads.languageUnknown'), original)} ariaLabel={uiText('downloads.language')} onChange={(language) => onChange({ ...value, language })} />
      </label>
      <label className="cn-field">
        <span className="cn-field-label">{uiText('downloads.subtitles')}</span>
        <SelectField value={value.subtitles} options={languageOptions(uiText('downloads.subtitlesNone'), original)} ariaLabel={uiText('downloads.subtitles')} onChange={(subtitles) => onChange({ ...value, subtitles })} />
      </label>
      <label className="cn-field cn-field-wide">
        <span className="cn-field-label">{uiText('downloads.note')}</span>
        <TextField value={value.note} placeholder={uiText('downloads.notePlaceholder')} ariaLabel={uiText('downloads.note')} onChange={(note) => onChange({ ...value, note: note.slice(0, 120) })} />
      </label>
    </div>
  )
}

/** One downloaded file on a title or library page: Play, its name, language, subtitles and note, Edit and Show in Files. */
export function FileRow({ file }: { file: LocalFile }): ReactElement {
  const store = currentStore()
  const info = useStoreValue((value) => value.fileInfo(file.path))
  const [editing, setEditing] = React.useState(false)
  const details: Details = { language: info?.language ?? '', subtitles: info?.subtitles ?? '', note: info?.note ?? '' }
  const summary = detailsText(info)
  return (
    <div className={`cn-file${editing ? ' editing' : ''}`}>
      <div className="cn-file-line">
        <button type="button" className="cn-file-play" onClick={(event) => playFile(file, event)} title={uiText('title.play')} aria-label={uiText('title.playEpisode', { name: fileLabel(file) })}><Play /></button>
        <span className="cn-file-name" title={file.path}>{fileLabel(file)}</span>
        {summary && <span className="cn-file-details" title={summary}>{summary}</span>}
        <button type="button" className={`cn-file-reveal${editing ? ' active' : ''}`} onClick={() => setEditing(!editing)} title={uiText('downloads.editDetails')} aria-label={uiText('downloads.editDetails')} aria-expanded={editing}><Tag /></button>
        <button type="button" className="cn-file-reveal" onClick={() => api.workspace.revealInFiles(file.path)} title={uiText('menu.revealInFiles')} aria-label={uiText('menu.revealInFiles')}><Folder /></button>
      </div>
      {editing && (
        <div className="cn-file-edit">
          <DetailsFields value={details} onChange={(next) => store.setFileInfo(file.path, next)} />
          <Button icon={<Check />} onClick={() => setEditing(false)}>{uiText('downloads.done')}</Button>
        </div>
      )}
    </div>
  )
}

/** Plays a title's only file, or asks which one when there are several (each named by its language and note). */
export function playVersion(files: readonly LocalFile[], event: { metaKey: boolean; ctrlKey: boolean; currentTarget: Element }, store: CinemaStore = currentStore()): void {
  if (files.length <= 1) { if (files[0]) playFile(files[0], event); return }
  const newTab = event.metaKey || event.ctrlKey
  const rect = event.currentTarget.getBoundingClientRect()
  void api.ui.openMenu(files.map((file, index) => {
    const details = detailsText(store.fileInfo(file.path))
    return { id: String(index), label: details || fileLabel(file), description: details ? fileLabel(file) : undefined, icon: <Play /> }
  }), { x: rect.left, y: rect.bottom + 4 }).then((picked) => {
    const file = picked === null ? undefined : files[Number(picked)]
    if (file) playFile(file, { metaKey: newTab, ctrlKey: false })
  })
}

const asCard = (saved: SavedTitle): TitleCard => ({ ...saved, overview: '', rating: 0, genreIds: [] })

/** The film a + click starts with: the open film page's title, else none. */
function startingFilm(store: CinemaStore, instanceId: string): TitleCard | null {
  const route = store.navigation.route(instanceId)
  if (route.page === 'title' && route.media === 'movie') {
    const loaded = store.loaded.get(`movie:${route.id}`)
    if (loaded && 'media' in loaded) return loaded
    const listed = store.state.myList.find((entry) => entry.media === 'movie' && entry.id === route.id)
    if (listed) return asCard(listed)
    const local = store.localFor('movie', route.id)
    const match = local && store.match(local)
    if (match) return asCard(match)
  }
  if (route.page === 'local') {
    const item = store.library.byKey.get(route.key)
    const match = item && store.match(item)
    if (match && match.media === 'movie') return asCard(match)
  }
  return null
}

function FilmChoice({ card, onChange }: { card: TitleCard; onChange: () => void }): ReactElement {
  const url = useImage({ tmdb: card.poster, size: 'w92' })
  return (
    <div className="cn-film-choice">
      <span className="cn-candidate-art">{url ? <img src={url} alt="" draggable={false} /> : <Film />}</span>
      <span className="cn-candidate-body">
        <span className="cn-candidate-title">{card.title}</span>
        <span className="cn-candidate-meta">{[card.year, card.rating ? `★ ${card.rating.toFixed(1)}` : ''].filter(Boolean).join(' · ')}</span>
        {card.overview && <span className="cn-candidate-overview">{card.overview}</span>}
      </span>
      <Button onClick={onChange}>{uiText('downloads.changeFilm')}</Button>
    </div>
  )
}

function FilmResult({ card, onPick }: { card: TitleCard; onPick: () => void }): ReactElement {
  const url = useImage({ tmdb: card.poster, size: 'w92' })
  return (
    <button type="button" className="cn-candidate" onClick={onPick}>
      <span className="cn-candidate-art">{url ? <img src={url} alt="" draggable={false} /> : <Film />}</span>
      <span className="cn-candidate-body">
        <span className="cn-candidate-title">{card.title}{card.year ? <span className="cn-candidate-year"> {card.year}</span> : null}</span>
        {card.overview && <span className="cn-candidate-overview">{card.overview}</span>}
      </span>
    </button>
  )
}

const SEARCH_DELAY_MS = 300
const FILTER_FROM = 8

/** A typed "Title 1999" becomes the search text and the year TMDB is asked to prefer. */
function searchTerms(text: string): { query: string; year: number | null } {
  const { title, year } = titleAndYear(text.trim())
  return { query: title || text.trim(), year }
}

interface Candidate { file: LocalFile; item: LocalItem; owner: string | null }

/** Every film file the library folder holds, with the film it belongs to now (its match, else none). */
function candidates(store: CinemaStore, items: readonly LocalItem[]): Candidate[] {
  return items.filter((item) => item.kind === 'movie').flatMap((item) => {
    const match = store.match(item)
    const owner = match ? `${match.title}${match.year ? ` (${match.year})` : ''}` : null
    return item.files.map((file) => ({ file, item, owner }))
  })
}

function CandidateRow({ entry, attached, locked, selected, open, details, original, onToggle, onOpen, onDetails }: {
  entry: Candidate
  attached: boolean
  /** Attached because its own name points to the film: it cannot be detached here, only described. */
  locked: boolean
  selected: boolean
  /** Attached files open their fields on demand; a newly picked file shows them while picked. */
  open: boolean
  details: Details | undefined
  original: string
  onToggle: () => void
  onOpen: () => void
  onDetails: (next: Details) => void
}): ReactElement {
  const name = entry.file.path.slice(entry.file.path.lastIndexOf('/') + 1)
  const owner = attached ? uiText(selected ? 'downloads.attached' : 'downloads.willDetach') : entry.owner ?? uiText('downloads.unidentified')
  const tip = open ? '' : entry.file.path
  const body = (
    <>
      <span className="cn-file-name">{name}</span>
      <span className={`cn-attach-owner${attached || entry.owner ? '' : ' none'}`}>{owner}</span>
      {entry.file.size !== null && <span className="cn-muted cn-pick-size">{formatSize(entry.file.size)}</span>}
    </>
  )
  return (
    <div className={`cn-attach-row${selected ? ' checked' : ''}${open ? ' open' : ''}${locked ? ' locked' : ''}`}>
      {attached ? (
        <div className="cn-attach-line split">
          <button type="button" className="cn-attach-tick" onClick={onToggle} disabled={locked} aria-pressed={selected} aria-label={`${uiText(selected ? 'downloads.detach' : 'downloads.attach')}: ${name}`}>
            <span className="cn-attach-check" aria-hidden="true">{selected ? <Check /> : null}</span>
          </button>
          <button type="button" className="cn-attach-open" onClick={onOpen} aria-expanded={open} title={tip} data-tooltip={tip}>
            {body}
            <span className="cn-attach-edit" aria-hidden="true"><Tag /></span>
          </button>
        </div>
      ) : (
        <button type="button" className="cn-attach-line" onClick={onToggle} aria-pressed={selected} title={tip} data-tooltip={tip}>
          <span className="cn-attach-check" aria-hidden="true">{selected ? <Check /> : null}</span>
          {body}
        </button>
      )}
      {open && details && <div className="cn-attach-details"><DetailsFields value={details} original={original} onChange={onDetails} /></div>}
    </div>
  )
}

/**
 * + in the page header (8 Dec): Cinema never adds, copies or moves a file.
 * Downloads go into the library folder by hand; here the user picks a film and
 * attaches files that folder already holds, each with its audio language,
 * subtitles and a note. `assignFiles` then files them under that film whatever
 * their names say.
 */
export function AttachFilesDialog({ instanceId, onClose }: { instanceId: string; onClose: () => void }): ReactElement {
  const store = currentStore()
  const [credential, includeAdult, libraryPath, myList, region, library, matches] = useStoreValue((value) => [value.credential, value.settings.includeAdult, value.settings.libraryPath, value.state.myList, value.settings.region, value.library, value.state.matches] as const, (a, b) => a.every((entry, index) => entry === b[index]))
  const [film, setFilm] = React.useState<TitleCard | null>(() => startingFilm(store, instanceId))
  const [draft, setDraft] = React.useState('')
  const [query, setQuery] = React.useState('')
  const [filter, setFilter] = React.useState('')
  const [selected, setSelected] = React.useState<ReadonlyMap<string, Details>>(new Map())
  /** Files already on the film: absent = unchanged, null = detach on save, details = changed. */
  const [kept, setKept] = React.useState<ReadonlyMap<string, Details | null>>(new Map())
  const [opened, setOpened] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (draft === query) return
    const timer = setTimeout(() => setQuery(draft), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [draft, query])
  const terms = searchTerms(query)
  const results = useAsync(!film && credential === 'ok' && terms.query ? `attach:${terms.query}|${terms.year ?? ''}|${includeAdult}` : null, async () => {
    const found = toPage(await store.tmdb.get('search/movie', { query: terms.query, year: terms.year ?? undefined, include_adult: includeAdult }), 'movie').results
    if (found.length || terms.year === null) return found.slice(0, 8)
    return toPage(await store.tmdb.get('search/movie', { query: terms.query, include_adult: includeAdult }), 'movie').results.slice(0, 8)
  })
  const suggestions = React.useMemo(() => myList.filter((entry) => entry.media === 'movie').slice(0, 4).map(asCard), [myList])
  const language = useTmdbValue(film && credential === 'ok' ? `movie/${film.id}|${region}` : null, `movie/${film?.id ?? 0}`, detailQuery('movie'), (raw) => toDetail(raw, 'movie', region)?.originalLanguage ?? '')
  const original = film && language.status === 'ready' ? language.value : ''
  React.useEffect(() => {
    if (!original) return
    setSelected((current) => new Map([...current].map(([path, details]) => [path, details.language ? details : { ...details, language: original }])))
  }, [original])
  React.useEffect(() => { setKept(new Map()); setOpened(null) }, [film?.id])

  const filmItem = film ? store.localFor('movie', film.id) : undefined
  const savedDetails = (path: string): Details => {
    const info = store.fileInfo(path)
    return { language: info?.language ?? '', subtitles: info?.subtitles ?? '', note: info?.note ?? '' }
  }
  const all = React.useMemo(() => candidates(store, library.items), [store, library, matches])
  const rows = React.useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase()
    const shown = needle ? all.filter((entry) => entry.file.path.toLocaleLowerCase().includes(needle) || (entry.owner ?? '').toLocaleLowerCase().includes(needle)) : all
    const rank = (entry: Candidate): number => (entry.item === filmItem ? 0 : entry.owner === null ? 1 : 2)
    return [...shown].sort((a, b) => rank(a) - rank(b) || b.file.mtimeMs - a.file.mtimeMs)
  }, [all, filter, filmItem])

  const toggle = (entry: Candidate): void => {
    if (entry.item === filmItem) {
      const next = new Map(kept)
      if (next.get(entry.file.path) === null) next.delete(entry.file.path)
      else next.set(entry.file.path, null)
      setKept(next)
      return
    }
    const next = new Map(selected)
    if (next.has(entry.file.path)) next.delete(entry.file.path)
    else {
      const info = store.fileInfo(entry.file.path)
      next.set(entry.file.path, { language: info?.language || original, subtitles: info?.subtitles ?? '', note: info?.note ?? '' })
      if (!film && !draft.trim()) {
        const text = entry.item.year ? `${entry.item.title} ${entry.item.year}` : entry.item.title
        setDraft(text)
        setQuery(text)
      }
    }
    setSelected(next)
  }
  const changed = [...kept].flatMap(([path, info]) => (info ? [{ path, info }] : []))
  const detached = [...kept].flatMap(([path, info]) => (info ? [] : [path]))
  const submit = (): void => {
    if (!film || !(selected.size || kept.size)) return
    store.detachFiles(detached)
    store.attachFiles(film, [...[...selected].map(([path, info]) => ({ path, info })), ...changed])
    onClose()
    store.go({ page: 'title', media: 'movie', id: film.id }, { instanceId })
  }
  const folder = libraryPath.trim()

  const footer = (
    <div className="cn-modal-footer">
      <Button onClick={onClose}>{uiText('downloads.cancel')}</Button>
      <Button primary icon={selected.size || !kept.size ? <Paperclip /> : <Check />} disabled={!film || !(selected.size || kept.size)} onClick={submit}>
        {selected.size > 1 ? plural('downloads.attachFiles', selected.size) : selected.size || !kept.size ? uiText('downloads.attach') : uiText('downloads.save')}
      </Button>
    </div>
  )

  return (
    <api.ui.Modal title={uiText('downloads.title')} size="medium" onClose={onClose} footer={footer} bodyClassName="cn-modal-body">
      <section className="cn-modal-section">
        <h3 className="cn-modal-heading">{uiText('downloads.film')}</h3>
        <div className={`cn-attach-film${film ? '' : ' searching'}`}>
        {film ? <FilmChoice card={film} onChange={() => { setFilm(null); setDraft(''); setQuery('') }} /> : credential !== 'ok' ? (
          <div className="cn-modal-note">
            <p className="cn-muted">{uiText('downloads.needsKey')}</p>
            <Button icon={<Settings />} onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.open')}</Button>
          </div>
        ) : (
          <>
            <div className="search-field cn-add-search">
              <Search className="search-field-icon" />
              <input className="search-field-input" autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { setQuery(draft); if (draft === query && results.status === 'ready' && results.value[0]) setFilm(results.value[0]) } }} aria-label={uiText('downloads.searchFilm')} placeholder={uiText('downloads.searchFilm')} />
            </div>
            <div className="cn-add-results">
              {!terms.query ? (
                suggestions.length ? (
                  <>
                    <span className="cn-field-label">{uiText('downloads.fromMyList')}</span>
                    <div className="cn-candidates">{suggestions.map((card) => <FilmResult key={card.id} card={card} onPick={() => setFilm(card)} />)}</div>
                  </>
                ) : <p className="cn-muted cn-add-empty">{uiText('downloads.searchHint')}</p>
              ) : results.status === 'loading' ? (
                <div className="cn-candidates" aria-busy="true">{[0, 1, 2].map((index) => <div key={index} className="cn-candidate cn-candidate-skeleton"><span className="cn-candidate-art cn-pending" /><span className="cn-candidate-body"><span className="cn-skel" style={{ width: '40%', height: 12 }} /><span className="cn-skel" style={{ width: '85%', height: 10, marginTop: 4 }} /></span></div>)}</div>
              ) : results.status === 'error' ? <p className="cn-muted cn-add-empty">{uiText('error.generic')}</p>
                : results.value.length
                  ? <div className="cn-candidates">{results.value.map((card) => <FilmResult key={card.id} card={card} onPick={() => setFilm(card)} />)}</div>
                  : <p className="cn-muted cn-add-empty">{uiText('search.none')}</p>}
            </div>
          </>
        )}
        </div>
      </section>
      <section className="cn-modal-section">
        <div className="cn-attach-head">
          <h3 className="cn-modal-heading">{uiText('downloads.files')}</h3>
          {all.length > FILTER_FROM && (
            <div className="search-field cn-attach-filter">
              <Search className="search-field-icon" />
              <input className="search-field-input" value={filter} onChange={(event) => setFilter(event.target.value)} aria-label={uiText('downloads.filter')} placeholder={uiText('downloads.filter')} />
            </div>
          )}
        </div>
        {!folder ? <p className="cn-muted">{uiText('library.noFolderDescription')}</p> : all.length ? (
          <div className="cn-attach-list">
            {rows.map((entry) => {
              const path = entry.file.path
              if (entry.item === filmItem && filmItem) {
                const state = kept.get(path)
                return (
                  <CandidateRow
                    key={path}
                    entry={entry}
                    attached
                    locked={!store.detachable(path, filmItem.key)}
                    selected={state !== null}
                    open={opened === path && state !== null}
                    details={state ?? savedDetails(path)}
                    original={original}
                    onToggle={() => toggle(entry)}
                    onOpen={() => setOpened(opened === path ? null : path)}
                    onDetails={(details) => setKept(new Map(kept).set(path, details))}
                  />
                )
              }
              return (
                <CandidateRow
                  key={path}
                  entry={entry}
                  attached={false}
                  locked={false}
                  selected={selected.has(path)}
                  open={selected.has(path)}
                  details={selected.get(path)}
                  original={original}
                  onToggle={() => toggle(entry)}
                  onOpen={() => toggle(entry)}
                  onDetails={(details) => setSelected(new Map(selected).set(path, details))}
                />
              )
            })}
            {!rows.length && <p className="cn-muted cn-add-empty">{uiText('search.none')}</p>}
          </div>
        ) : <p className="cn-muted cn-add-empty">{uiText('downloads.noFiles')}</p>}
        {folder && (
          <div className="cn-attach-foot">
            <span className="cn-muted cn-modal-hint">{uiText('downloads.libraryHint', { folder })}</span>
            <button type="button" className="cn-link-btn" onClick={() => api.workspace.revealInFiles(folder)}><Folder />{uiText('downloads.showFolder')}</button>
          </div>
        )}
      </section>
    </api.ui.Modal>
  )
}
