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
import { lazyMemo, useAsync, useStoreValue, useTmdbValue } from './hooks'
import { Button, fileLabel, playFile, useDrawn } from './parts'
import { formatSize, labelOrder, languageName } from './format'
import { Check, Film, Folder, Paperclip, Play, Search, Settings, Tag } from './icons'

type Details = Omit<FileInfo, 'title'>

type Option = { value: string; label: string }
/** The named, sorted languages per UI language and extra code: built once instead of on every draw. */
const namedLanguages = new Map<string, Option[]>()

function languageOptions(none: string, extra?: string): Option[] {
  const key = `${api.ui.language()}|${extra ?? ''}`
  let named = namedLanguages.get(key)
  if (!named) {
    const codes = [...LANGUAGES, ...(extra && !(LANGUAGES as readonly string[]).includes(extra) ? [extra] : [])]
    const order = labelOrder()
    named = codes.map((code) => ({ value: code, label: languageName(code) })).sort((a, b) => order.compare(a.label, b.label))
    namedLanguages.set(key, named)
  }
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

interface Candidate { file: LocalFile; item: LocalItem; owner: string | null; path: string; ownerText: string }

/** Every film file the library folder holds, with the film it belongs to now (its match, else none). */
function candidates(store: CinemaStore, items: readonly LocalItem[]): Candidate[] {
  return items.filter((item) => item.kind === 'movie').flatMap((item) => {
    const match = store.match(item)
    const owner = match ? `${match.title}${match.year ? ` (${match.year})` : ''}` : null
    const ownerText = (owner ?? '').toLocaleLowerCase()
    return item.files.map((file) => ({ file, item, owner, path: file.path.toLocaleLowerCase(), ownerText }))
  })
}

interface CandidateRowProps {
  entry: Candidate
  attached: boolean
  /** Attached because its own name points to the film: it cannot be detached here, only described. */
  locked: boolean
  selected: boolean
  /** Attached files open their fields on demand; a newly picked file shows them while picked. */
  open: boolean
  details: Details | undefined
  original: string
  onToggle: (entry: Candidate) => void
  onOpen: (entry: Candidate) => void
  onDetails: (entry: Candidate, next: Details) => void
}

const sameDetails = (a: Details | undefined, b: Details | undefined): boolean => a === b || (!!a && !!b && a.language === b.language && a.subtitles === b.subtitles && a.note === b.note)
const sameRow = (a: CandidateRowProps, b: CandidateRowProps): boolean => a.entry === b.entry && a.attached === b.attached && a.locked === b.locked && a.selected === b.selected && a.open === b.open && a.original === b.original
  && a.onToggle === b.onToggle && a.onOpen === b.onOpen && a.onDetails === b.onDetails && sameDetails(a.details, b.details)

/** One library file in the attach dialog; drawn again only when its own props change, not on every keystroke (8 Dec). */
const CandidateRow = lazyMemo(function CandidateRow({ entry, attached, locked, selected, open, details, original, onToggle, onOpen, onDetails }: CandidateRowProps): ReactElement {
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
          <button type="button" className="cn-attach-tick" onClick={() => onToggle(entry)} disabled={locked} aria-pressed={selected} aria-label={`${uiText(selected ? 'downloads.detach' : 'downloads.attach')}: ${name}`}>
            <span className="cn-attach-check" aria-hidden="true">{selected ? <Check /> : null}</span>
          </button>
          <button type="button" className="cn-attach-open" onClick={() => onOpen(entry)} aria-expanded={open} title={tip} data-tooltip={tip}>
            {body}
            <span className="cn-attach-edit" aria-hidden="true"><Tag /></span>
          </button>
        </div>
      ) : (
        <button type="button" className="cn-attach-line" onClick={() => onToggle(entry)} aria-pressed={selected} title={tip} data-tooltip={tip}>
          <span className="cn-attach-check" aria-hidden="true">{selected ? <Check /> : null}</span>
          {body}
        </button>
      )}
      {open && details && <div className="cn-attach-details"><DetailsFields value={details} original={original} onChange={(next) => onDetails(entry, next)} /></div>}
    </div>
  )
}, sameRow)

/** Rows a long file list draws at once; the rest wait behind one spacer of their height and are drawn while idle (8 Dec). */
const LIST_WINDOW = 40

/** The attach dialog's file list: the rows in view first, the rest while the frame is idle, at the same scroll height. */
function CandidateList({ count, children }: { count: number; children: (index: number) => ReactElement }): ReactElement {
  const list = React.useRef<HTMLDivElement>(null)
  const [shown, grow] = useDrawn(count, LIST_WINDOW, () => list.current?.ownerDocument.defaultView)
  const [size, setSize] = React.useState({ row: 36, gap: 2 })
  const measure = React.useCallback(() => {
    const element = list.current
    const view = element?.ownerDocument.defaultView
    if (!element || !view) return
    const row = element.querySelector('.cn-attach-line')?.getBoundingClientRect().height ?? 0
    const gap = parseFloat(view.getComputedStyle(element).rowGap) || 0
    if (row > 0) setSize((current) => (current.row === row && current.gap === gap ? current : { row, gap }))
    // Rows stay drawn once reached, and one list height below the visible ones.
    grow(Math.ceil((element.scrollTop + element.clientHeight * 2) / ((row || 36) + gap)) + 1)
  }, [grow])
  React.useLayoutEffect(() => { if (count > LIST_WINDOW) measure() }, [count > LIST_WINDOW, measure])
  const rest = count - Math.min(shown, count)
  const rows: ReactElement[] = []
  for (let index = 0; index < count - rest; index++) rows.push(children(index))
  return (
    <div className="cn-attach-list" ref={list} onScroll={rest > 0 ? measure : undefined}>
      {rows}
      {rest > 0 && <div className="cn-attach-rest" aria-hidden="true" style={{ height: rest * (size.row + size.gap) - size.gap }} />}
      {!count && <p className="cn-muted cn-add-empty">{uiText('search.none')}</p>}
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
    const shown = needle ? all.filter((entry) => entry.path.includes(needle) || entry.ownerText.includes(needle)) : all
    const rank = (entry: Candidate): number => (entry.item === filmItem ? 0 : entry.owner === null ? 1 : 2)
    return [...shown].sort((a, b) => rank(a) - rank(b) || b.file.mtimeMs - a.file.mtimeMs)
  }, [all, filter, filmItem])

  /** The handlers below read the latest render's values, so they stay the same functions and rows skip redraws. */
  const latest = React.useRef({ filmItem, kept, selected, original, film, draft })
  latest.current = { filmItem, kept, selected, original, film, draft }
  const toggle = React.useCallback((entry: Candidate): void => {
    const { filmItem, kept, selected, original, film, draft } = latest.current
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
  }, [store])
  const openAttached = React.useCallback((entry: Candidate) => setOpened((current) => (current === entry.file.path ? null : entry.file.path)), [])
  const describeAttached = React.useCallback((entry: Candidate, details: Details) => setKept((current) => new Map(current).set(entry.file.path, details)), [])
  const describePicked = React.useCallback((entry: Candidate, details: Details) => setSelected((current) => new Map(current).set(entry.file.path, details)), [])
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
          <CandidateList count={rows.length}>
            {(index) => {
              const entry = rows[index]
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
                    onToggle={toggle}
                    onOpen={openAttached}
                    onDetails={describeAttached}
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
                  onToggle={toggle}
                  onOpen={toggle}
                  onDetails={describePicked}
                />
              )
            }}
          </CandidateList>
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
