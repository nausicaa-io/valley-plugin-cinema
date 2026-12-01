/** Languages offered for a downloaded file's audio and subtitles (ISO 639 codes; names come from `Intl.DisplayNames`). */
export const LANGUAGES = ['en', 'de', 'gsw', 'fr', 'it', 'es', 'pt', 'nl', 'sv', 'da', 'no', 'fi', 'pl', 'cs', 'hu', 'ro', 'ru', 'uk', 'tr', 'el', 'he', 'ar', 'hi', 'ja', 'ko', 'zh', 'th'] as const

/**
 * Which created realm path each picked file became: the import keeps the name
 * or adds " (n)" before the extension on a collision, and leaves out skipped
 * files (null). Paths are used once, in the order the files were picked.
 */
export function pairImported(names: readonly string[], created: readonly string[]): Array<string | null> {
  const free = [...created]
  return names.map((name) => {
    const dot = name.lastIndexOf('.')
    const stem = dot > 0 ? name.slice(0, dot) : name
    const extension = dot > 0 ? name.slice(dot) : ''
    const escape = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const pattern = new RegExp(`^${escape(stem)}(?: \\(\\d+\\))?${escape(extension)}$`)
    const index = free.findIndex((path) => pattern.test(path.slice(path.lastIndexOf('/') + 1)))
    if (index < 0) return null
    return free.splice(index, 1)[0]
  })
}
