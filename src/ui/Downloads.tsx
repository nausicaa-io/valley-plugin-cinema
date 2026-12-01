import type { ReactElement, DragEvent as ReactDragEvent } from 'react'
import { React, api } from '../runtime'
import { plural, uiText } from '../localization'
import { currentStore, type CinemaStore } from '../data/store'
import { toPage, type TitleCard } from '../model/tmdb'
import { isVideo } from '../model/filename'
import { LANGUAGES, pairImported } from '../model/downloads'
import type { FileInfo, SavedTitle } from '../model/state'
import type { LocalFile } from '../model/library'
import { useImage } from '../data/images'
import { useAsync, useStoreValue } from './hooks'
import { Button, fileLabel, playFile } from './parts'
import { formatSize, languageName } from './format'
import { Check, Download, Folder, Play, Plus, Search, Settings, Tag, X } from './icons'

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
    <div className="cn-candidate chosen cn-film-choice">
      <span className="cn-candidate-art">{url ? <img src={url} alt="" draggable={false} /> : null}</span>
      <span className="cn-candidate-body"><span className="cn-candidate-title">{card.title}{card.year ? ` (${card.year})` : ''}</span></span>
      <Button onClick={onChange}>{uiText('downloads.changeFilm')}</Button>
    </div>
  )
}

function FilmResult({ card, onPick }: { card: TitleCard; onPick: () => void }): ReactElement {
  const url = useImage({ tmdb: card.poster, size: 'w92' })
  return (
    <button type="button" className="cn-candidate" onClick={onPick}>
      <span className="cn-candidate-art">{url ? <img src={url} alt="" draggable={false} /> : null}</span>
      <span className="cn-candidate-body">
        <span className="cn-candidate-title">{card.title}{card.year ? ` (${card.year})` : ''}</span>
        {card.overview && <span className="cn-candidate-overview">{card.overview}</span>}
      </span>
    </button>
  )
}

interface Picked { id: number; file: File; details: Details }

let nextPick = 1

/**
 * + in the page header (1 Dec): pick a film, add one or more downloaded video
 * files with their audio language, subtitles and a note. The files are copied
 * into the library folder (`<library>/Movies/<Title (Year)>`), never sorted
 * into the realm's other folders; the originals stay where they were.
 */
export function AddDownloadDialog({ instanceId, onClose }: { instanceId: string; onClose: () => void }): ReactElement {
  const store = currentStore()
  const [credential, includeAdult, libraryPath] = useStoreValue((value) => [value.credential, value.settings.includeAdult, value.settings.libraryPath] as const, (a, b) => a.every((entry, index) => entry === b[index]))
  const [film, setFilm] = React.useState<TitleCard | null>(() => startingFilm(store, instanceId))
  const [draft, setDraft] = React.useState('')
  const [query, setQuery] = React.useState('')
  const [picked, setPicked] = React.useState<Picked[]>([])
  const [dragging, setDragging] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const input = React.useRef<HTMLInputElement>(null)
  const results = useAsync(!film && credential === 'ok' && query.trim() ? `add:${query}` : null, async () => toPage(await store.tmdb.get('search/movie', { query: query.trim(), include_adult: includeAdult }), 'movie').results.slice(0, 8))
  const folder = film ? store.downloadFolder(film) : null
  const original = film && 'originalLanguage' in film ? String((film as { originalLanguage?: string }).originalLanguage ?? '') : ''

  const addFiles = (files: readonly File[]): void => {
    const videos = files.filter((file) => isVideo(file.name))
    setError(videos.length < files.length ? uiText('downloads.notVideo') : '')
    if (!videos.length) return
    setPicked((current) => [...current, ...videos.map((file) => ({ id: nextPick++, file, details: { ...EMPTY_DETAILS, language: original } }))])
  }
  const onDrop = (event: ReactDragEvent): void => {
    event.preventDefault()
    setDragging(false)
    addFiles(Array.from(event.dataTransfer.files ?? []))
  }
  const submit = async (): Promise<void> => {
    if (!film || !folder || !picked.length || busy) return
    setBusy(true)
    setError('')
    try {
      const created = await api.files.importDropped(picked.map((entry) => entry.file), { folder })
      const paths = pairImported(picked.map((entry) => entry.file.name), created)
      const added = picked.flatMap((entry, index) => (paths[index] ? [{ path: paths[index]!, info: entry.details }] : []))
      if (!added.length) { setError(uiText('downloads.nothingAdded')); return }
      store.addDownloads(film, added)
      onClose()
      store.go({ page: 'title', media: 'movie', id: film.id }, { instanceId })
    } catch {
      setError(uiText('downloads.failed'))
    } finally {
      setBusy(false)
    }
  }

  const footer = (
    <div className="cn-modal-footer">
      <Button onClick={onClose}>{uiText('downloads.cancel')}</Button>
      <Button primary icon={<Download />} disabled={!film || !folder || !picked.length || busy} onClick={() => { void submit() }}>
        {busy ? uiText('downloads.adding') : picked.length > 1 ? plural('downloads.addFiles', picked.length) : uiText('downloads.add')}
      </Button>
    </div>
  )

  return (
    <api.ui.Modal title={uiText('downloads.title')} size="medium" onClose={() => { if (!busy) onClose() }} footer={footer} bodyClassName="cn-modal-body">
      <section className="cn-modal-section">
        <h3 className="cn-modal-heading">{uiText('downloads.film')}</h3>
        {film ? <FilmChoice card={film} onChange={() => { setFilm(null); setDraft(''); setQuery('') }} /> : credential !== 'ok' ? (
          <div className="cn-modal-note">
            <p className="cn-muted">{uiText('downloads.needsKey')}</p>
            <Button icon={<Settings />} onClick={() => api.workspace.openOwnSettings()}>{uiText('credential.open')}</Button>
          </div>
        ) : (
          <>
            <div className="cn-identify-search">
              <div className="search-field">
                <Search className="search-field-icon" />
                <input className="search-field-input" autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') setQuery(draft) }} aria-label={uiText('downloads.searchFilm')} placeholder={uiText('downloads.searchFilm')} />
              </div>
              <Button icon={<Search />} onClick={() => setQuery(draft)}>{uiText('local.search')}</Button>
            </div>
            {results.status === 'loading' && <api.ui.ContentLoader compact label={uiText('grid.loading')} />}
            {results.status === 'error' && <p className="cn-muted">{uiText('error.generic')}</p>}
            {results.status === 'ready' && (results.value.length
              ? <div className="cn-candidates">{results.value.map((card) => <FilmResult key={card.id} card={card} onPick={() => setFilm(card)} />)}</div>
              : <p className="cn-muted">{uiText('search.none')}</p>)}
          </>
        )}
      </section>
      <section className="cn-modal-section">
        <h3 className="cn-modal-heading">{uiText('downloads.files')}</h3>
        {picked.map((entry) => (
          <div key={entry.id} className="cn-pick">
            <div className="cn-pick-head">
              <span className="cn-file-name" title={entry.file.name}>{entry.file.name}</span>
              <span className="cn-muted cn-pick-size">{formatSize(entry.file.size)}</span>
              <button type="button" className="cn-file-play" title={uiText('downloads.remove')} aria-label={uiText('downloads.remove')} onClick={() => setPicked((current) => current.filter((other) => other.id !== entry.id))}><X /></button>
            </div>
            <DetailsFields value={entry.details} original={original} onChange={(details) => setPicked((current) => current.map((other) => (other.id === entry.id ? { ...other, details } : other)))} />
          </div>
        ))}
        <div
          className={`cn-drop${dragging ? ' over' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <span>{picked.length ? uiText('downloads.dropMore') : uiText('downloads.drop')}</span>
          <Button icon={<Plus />} onClick={() => input.current?.click()}>{uiText('downloads.choose')}</Button>
          <input ref={input} type="file" multiple hidden accept="video/*,.mkv,.avi,.m4v,.webm,.mov,.mp4" onChange={(event) => { addFiles(Array.from(event.target.files ?? [])); event.target.value = '' }} />
        </div>
        {film && (folder
          ? <p className="cn-muted cn-modal-hint">{uiText('downloads.copiedTo', { folder })}</p>
          : <p className="cn-muted cn-modal-hint">{libraryPath.trim() ? '' : uiText('library.noFolderDescription')}</p>)}
        {error && <p className="cn-modal-error" role="alert">{error}</p>}
      </section>
    </api.ui.Modal>
  )
}
