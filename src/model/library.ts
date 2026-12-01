import { POSTER_NAMES, isImage, isVideo, normalizeKey, parseVideoPath, stem, type ParsedVideo } from './filename'

export interface LocalFile {
  path: string
  season: number | null
  episode: number | null
  /** Episode name from the file, or '' for a film. */
  name: string
  mtimeMs: number
  size: number | null
}

export interface LocalItem {
  /** `movie:<title>:<year>` or `tv:<show>`: the key matches are saved under. */
  key: string
  kind: 'movie' | 'tv'
  title: string
  year: number | null
  files: LocalFile[]
  /** Newest file's modification time. */
  addedAt: number
  /** Realm path of a poster image found beside the files, or null. */
  poster: string | null
}

export interface Library {
  items: LocalItem[]
  byKey: ReadonlyMap<string, LocalItem>
  videoCount: number
}

export interface LibraryEntry {
  relPath: string
  mtimeMs?: number
  size?: number
}

export const EMPTY_LIBRARY: Library = { items: [], byKey: new Map(), videoCount: 0 }

/** A realm-relative folder setting without leading, trailing or doubled slashes. */
export function normalizeFolder(value: unknown): string {
  return typeof value === 'string' ? value.trim().split('/').filter((part) => part && part !== '.').join('/') : ''
}

function inside(root: string, path: string): string | null {
  if (!root) return path
  return path.startsWith(`${root}/`) ? path.slice(root.length + 1) : null
}

const folderOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')

const titleOrder = new Intl.Collator(undefined, { sensitivity: 'base' })
/** `localeCompare` without arguments, as one collator instead of one per comparison. */
const pathOrder = new Intl.Collator()
const fileOrder = (a: LocalFile, b: LocalFile): number => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0) || pathOrder.compare(a.path, b.path)
const itemOrder = (a: LocalItem, b: LocalItem): number => titleOrder.compare(a.title, b.title) || (a.year ?? 0) - (b.year ?? 0)

/** What one path inside the library is, worked out once from its name. */
type Reading =
  | { kind: 'skip' }
  | { kind: 'poster' }
  | { kind: 'video'; parsed: ParsedVideo; media: 'movie' | 'tv'; title: string; key: string }

const SKIP: Reading = { kind: 'skip' }
const POSTER: Reading = { kind: 'poster' }

function read(relative: string): Reading {
  if (relative.startsWith('.') || relative.includes('/.')) return SKIP
  if (isImage(relative)) {
    const name = stem(relative.slice(relative.lastIndexOf('/') + 1)).toLowerCase()
    return (POSTER_NAMES as readonly string[]).includes(name) ? POSTER : SKIP
  }
  const parsed = isVideo(relative) ? parseVideoPath(relative) : null
  if (!parsed) return SKIP
  const media = parsed.kind === 'movie' ? 'movie' : 'tv'
  const title = parsed.kind === 'movie' ? parsed.title : parsed.show
  const key = media === 'movie' ? `movie:${normalizeKey(title)}:${parsed.year ?? ''}` : `tv:${normalizeKey(title)}`
  return { kind: 'video', parsed, media, title, key }
}

/** The library folder's films and series, one item per title, from the index entries under it. */
export function buildLibrary(entries: readonly LibraryEntry[], rootSetting: string): Library {
  return build(entries, rootSetting, read)
}

/**
 * `buildLibrary` for one observation (30 Nov): paths already read are not
 * parsed again when the folder changes, so adding one file costs one parse,
 * not one per file. Paths that left the folder are forgotten.
 */
export function createLibraryBuilder(): (entries: readonly LibraryEntry[], rootSetting: string) => Library {
  let known = new Map<string, Reading>()
  return (entries, rootSetting) => {
    const next = new Map<string, Reading>()
    const library = build(entries, rootSetting, (relative) => {
      const reading = known.get(relative) ?? read(relative)
      next.set(relative, reading)
      return reading
    })
    known = next
    return library
  }
}

function build(entries: readonly LibraryEntry[], rootSetting: string, readPath: (relative: string) => Reading): Library {
  const root = normalizeFolder(rootSetting)
  const posters = new Map<string, string>()
  const items = new Map<string, LocalItem>()
  let videoCount = 0
  for (const entry of entries) {
    const relative = inside(root, entry.relPath)
    if (relative === null) continue
    const reading = readPath(relative)
    if (reading.kind === 'skip') continue
    if (reading.kind === 'poster') { posters.set(folderOf(entry.relPath), entry.relPath); continue }
    const { parsed, media: kind, title, key } = reading
    videoCount++
    const mtimeMs = entry.mtimeMs ?? 0
    const file: LocalFile = {
      path: entry.relPath,
      season: parsed.kind === 'episode' ? parsed.season : null,
      episode: parsed.kind === 'episode' ? parsed.episode : null,
      name: parsed.kind === 'episode' ? parsed.name : '',
      mtimeMs,
      size: entry.size ?? null
    }
    const item = items.get(key)
    if (item) {
      item.files.push(file)
      item.addedAt = Math.max(item.addedAt, mtimeMs)
      if (item.year === null && parsed.year !== null) item.year = parsed.year
    } else {
      items.set(key, { key, kind, title, year: parsed.year, files: [file], addedAt: mtimeMs, poster: null })
    }
  }
  for (const item of items.values()) {
    if (item.files.length > 1) item.files.sort(fileOrder)
    // The poster of the file's own folder, else of a parent folder up to the library root ("Show/poster.jpg" for "Show/Season 1/…").
    for (let folder = folderOf(item.files[0].path); folder && folder !== root && (!root || folder.startsWith(`${root}/`)); folder = folderOf(folder)) {
      const found = posters.get(folder)
      if (found) { item.poster = found; break }
    }
  }
  const sorted = [...items.values()].sort(itemOrder)
  return { items: sorted, byKey: new Map(sorted.map((item) => [item.key, item])), videoCount }
}

/** The local files of one series season and episode, for marking episodes the library holds. */
export function episodeFile(item: LocalItem | undefined, season: number, episode: number): LocalFile | undefined {
  return item?.files.find((file) => file.season === season && file.episode === episode)
}

/**
 * Files added to a film with + (1 Dec) join that film's item, whatever their
 * names say; `assigned` is `CinemaState.files`. The library is returned as it
 * is when no file moves.
 */
export function assignFiles(library: Library, assigned: Readonly<Record<string, { title?: { key: string; title: string; year: number | null } }>>): Library {
  const moves = library.items.some((item) => item.files.some((file) => {
    const target = assigned[file.path]?.title
    return target !== undefined && target.key !== item.key
  }))
  if (!moves) return library
  const items = new Map<string, LocalItem>()
  const start = (key: string, from: LocalItem, target?: { title: string; year: number | null }): LocalItem => {
    const existing = library.byKey.get(key)
    const item: LocalItem = existing
      ? { ...existing, files: [], addedAt: 0 }
      : { key, kind: 'movie', title: target?.title ?? from.title, year: target?.year ?? null, files: [], addedAt: 0, poster: from.poster }
    items.set(key, item)
    return item
  }
  for (const item of library.items) {
    for (const file of item.files) {
      const target = assigned[file.path]?.title
      const key = target?.key ?? item.key
      const entry = items.get(key) ?? start(key, item, target)
      entry.files.push(file)
      entry.addedAt = Math.max(entry.addedAt, file.mtimeMs)
    }
  }
  for (const item of items.values()) if (item.files.length > 1) item.files.sort(fileOrder)
  const sorted = [...items.values()].sort(itemOrder)
  return { items: sorted, byKey: new Map(sorted.map((item) => [item.key, item])), videoCount: library.videoCount }
}
