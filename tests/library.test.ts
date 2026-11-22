import { describe, expect, it } from 'vitest'
import { buildLibrary, episodeFile, normalizeFolder } from '../src/model/library'

const root = '.archive/entertainment'
const entry = (path: string, mtimeMs = 1) => ({ relPath: `${root}/${path}`, mtimeMs, size: 10 })

describe('library model', () => {
  it('groups films and the episodes of a series, sorted, with posters found beside them', () => {
    const library = buildLibrary([
      entry('Series/Pioneer One/Season 1/Pioneer One S01E02.mkv', 5),
      entry('Series/Pioneer One/Season 1/Pioneer One S01E01.mkv', 3),
      entry('Series/Pioneer One/poster.jpg'),
      entry('Movies/Sintel (2010)/Sintel.2010.mkv', 9),
      entry('Movies/Sintel (2010)/folder.png'),
      entry('Big Buck Bunny (2008).mp4', 2),
      entry('poster.jpg'),
      entry('Movies/Sintel (2010)/Sintel.2010.srt'),
      entry('.hidden/Secret (2001).mkv'),
      { relPath: 'elsewhere/Other (2000).mkv', mtimeMs: 1 }
    ], `${root}/`)
    expect(library.videoCount).toBe(4)
    expect(library.items.map((item) => item.key)).toEqual(['movie:big buck bunny:2008', 'tv:pioneer one', 'movie:sintel:2010'])
    const show = library.byKey.get('tv:pioneer one')!
    expect(show.files.map((file) => file.episode)).toEqual([1, 2])
    expect(show.addedAt).toBe(5)
    expect(show.poster).toBe(`${root}/Series/Pioneer One/poster.jpg`)
    expect(library.byKey.get('movie:sintel:2010')!.poster).toBe(`${root}/Movies/Sintel (2010)/folder.png`)
    // A poster in the library root belongs to no single film.
    expect(library.byKey.get('movie:big buck bunny:2008')!.poster).toBeNull()
    expect(episodeFile(show, 1, 2)?.path).toBe(`${root}/Series/Pioneer One/Season 1/Pioneer One S01E02.mkv`)
    expect(episodeFile(show, 2, 1)).toBeUndefined()
  })

  it('normalizes the folder setting', () => {
    expect(normalizeFolder(' /.meadow//lounge/entertainment/ ')).toBe('.meadow/lounge/entertainment')
    expect(normalizeFolder(undefined)).toBe('')
  })
})
