import { POSTER_NAMES, isImage, isVideo, normalizeKey, parseVideoPath, stem } from './filename'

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

/** The library folder's films and series, one item per title, from the index entries under it. */
export function buildLibrary(entries: readonly LibraryEntry[], rootSetting: string): Library {
  const root = normalizeFolder(rootSetting)
  const posters = new Map<string, string>()
  const items = new Map<string, LocalItem>()
  let videoCount = 0
  for (const entry of entries) {
    const relative = inside(root, entry.relPath)
    if (relative === null || relative.split('/').some((part) => part.startsWith('.'))) continue
    if (isImage(relative)) {
      const name = stem(relative.slice(relative.lastIndexOf('/') + 1)).toLowerCase()
      if ((POSTER_NAMES as readonly string[]).includes(name)) posters.set(folderOf(entry.relPath), entry.relPath)
      continue
    }
    if (!isVideo(relative)) continue
    const parsed = parseVideoPath(relative)
    if (!parsed) continue
    videoCount++
    const kind = parsed.kind === 'movie' ? 'movie' : 'tv'
    const title = parsed.kind === 'movie' ? parsed.title : parsed.show
    const key = kind === 'movie' ? `movie:${normalizeKey(title)}:${parsed.year ?? ''}` : `tv:${normalizeKey(title)}`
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
    item.files.sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || (a.episode ?? 0) - (b.episode ?? 0) || a.path.localeCompare(b.path))
    // The poster of the file's own folder, else of a parent folder up to the library root ("Show/poster.jpg" for "Show/Season 1/…").
    for (let folder = folderOf(item.files[0].path); folder && folder !== root && (!root || folder.startsWith(`${root}/`)); folder = folderOf(folder)) {
      const found = posters.get(folder)
      if (found) { item.poster = found; break }
    }
  }
  const sorted = [...items.values()].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || (a.year ?? 0) - (b.year ?? 0))
  return { items: sorted, byKey: new Map(sorted.map((item) => [item.key, item])), videoCount }
}

/** The local files of one series season and episode, for marking episodes the library holds. */
export function episodeFile(item: LocalItem | undefined, season: number, episode: number): LocalFile | undefined {
  return item?.files.find((file) => file.season === season && file.episode === episode)
}
