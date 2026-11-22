/**
 * Reads what a downloaded file is from its path inside the library folder:
 * a film ("Title (2008).mkv", "Title.2008.1080p.WEB.mkv") or an episode
 * ("Show/Season 1/Show S01E02.mkv", "Show 1x02.mp4", "Show/Season 2/03 - Name.mkv").
 */
export const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'mkv', 'mov', 'webm', 'avi'] as const
export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const
export const POSTER_NAMES = ['poster', 'folder', 'cover'] as const

export type ParsedVideo =
  | { kind: 'movie'; title: string; year: number | null }
  | { kind: 'episode'; show: string; year: number | null; season: number; episode: number; name: string }

const SEASON_FOLDER = /^(?:season|staffel|saison|temporada|stagione|s)[\s._-]*(\d{1,3})$/i
const CATEGORY_FOLDER = /^(?:movies?|films?|filme|kino|series|serien|séries|tv|tv[\s._-]?shows?|shows?|television)$/i
const EPISODE = /(?:^|[\s._\-[(])s(\d{1,2})[\s._-]?e(\d{1,3})(?:[\s._-]?e\d{1,3})?(?=$|[\s._\-)\]])/i
const CROSS_EPISODE = /(?:^|[\s._\-[(])(\d{1,2})x(\d{2,3})(?=$|[\s._\-)\]])/i
const LEADING_EPISODE = /^(?:e|ep|episode|folge|épisode)?[\s._-]*(\d{1,3})(?=$|[\s._-])/i
const YEAR = /(?:^|[\s._([-])((?:19|20)\d{2})(?=$|[\s._)\]-])/
const JUNK = /[\s._-](?:2160p|1080p|720p|576p|480p|4k|uhd|hdr(?:10)?|dv|bluray|blu-ray|brrip|bdrip|web-?dl|webrip|web|hdtv|dvdrip|x26[45]|h[.\s]?26[45]|hevc|avc|aac|ac3|dts|ddp?5[.\s]1|atmos|remux|proper|repack|extended|unrated|imax|multi|dubbed|subbed)(?=$|[\s._-]).*$/i

export function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

export function isVideo(path: string): boolean {
  return (VIDEO_EXTENSIONS as readonly string[]).includes(extensionOf(path))
}

export function isImage(path: string): boolean {
  return (IMAGE_EXTENSIONS as readonly string[]).includes(extensionOf(path))
}

export function stem(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** Dots, underscores, bracketed tags and release junk become plain words. */
export function cleanTitle(raw: string): string {
  return raw
    .replace(JUNK, '')
    .replace(/\[[^\]]*\]|\{[^}]*\}/g, ' ')
    .replace(/[._]+/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s-]+|[\s-]+$/g, '')
    .trim()
}

/** Title and year of a "Title (Year) junk" name; the year is the last plausible one, so "2001 A Space Odyssey (1968)" keeps its title. */
export function titleAndYear(raw: string): { title: string; year: number | null } {
  const base = raw.replace(JUNK, '')
  let found: RegExpExecArray | null = null
  const pattern = new RegExp(YEAR.source, 'g')
  for (let match = pattern.exec(base); match; match = pattern.exec(base)) {
    if (match.index > 0) found = match
    pattern.lastIndex = match.index + 1
  }
  if (found && found.index > 0) {
    const title = cleanTitle(base.slice(0, found.index))
    if (title) return { title, year: Number(found[1]) }
  }
  return { title: cleanTitle(base), year: null }
}

/** Key that groups the files of one film or one series, independent of punctuation and case. */
export function normalizeKey(title: string): string {
  return title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

/** The folders between the library root and the file, without season and category folders. */
function titleFolders(folders: readonly string[]): string[] {
  return folders.filter((folder) => !SEASON_FOLDER.test(folder) && !CATEGORY_FOLDER.test(folder))
}

/**
 * @param relative the path inside the library folder, POSIX separators.
 */
export function parseVideoPath(relative: string): ParsedVideo | null {
  if (!isVideo(relative)) return null
  const parts = relative.split('/').filter(Boolean)
  const file = parts.pop() ?? ''
  const base = stem(file)
  const folders = parts
  const named = titleFolders(folders)
  const showFolder = named.length ? named[named.length - 1] : ''
  const seasonFolder = [...folders].reverse().find((folder) => SEASON_FOLDER.test(folder))

  const marker = EPISODE.exec(base) ?? CROSS_EPISODE.exec(base)
  if (marker) {
    const season = Number(marker[1])
    const episode = Number(marker[2])
    const before = titleAndYear(base.slice(0, marker.index))
    const fromFolder = showFolder ? titleAndYear(showFolder) : null
    const show = before.title || fromFolder?.title || ''
    if (show) {
      const name = cleanTitle(base.slice(marker.index + marker[0].length))
      return { kind: 'episode', show, year: before.year ?? fromFolder?.year ?? null, season, episode, name }
    }
  }
  if (seasonFolder && showFolder) {
    const leading = LEADING_EPISODE.exec(base)
    if (leading) {
      const fromFolder = titleAndYear(showFolder)
      const season = Number(SEASON_FOLDER.exec(seasonFolder)![1])
      const name = cleanTitle(base.slice(leading[0].length))
      return { kind: 'episode', show: fromFolder.title, year: fromFolder.year, season, episode: Number(leading[1]), name }
    }
  }
  const fromFile = titleAndYear(base)
  if (showFolder) {
    const fromFolder = titleAndYear(showFolder)
    // A film in its own "Title (Year)" folder: the folder names it better than "movie.mkv" or a release name.
    if (fromFolder.year && (!fromFile.year || normalizeKey(fromFile.title) === normalizeKey(fromFolder.title))) return { kind: 'movie', ...fromFolder }
  }
  return { kind: 'movie', ...fromFile, title: fromFile.title || cleanTitle(showFolder) || base }
}
