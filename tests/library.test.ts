import { describe, expect, it } from 'vitest'
import { assignFiles, buildLibrary, episodeFile, normalizeFolder } from '../src/model/library'
import { pairImported } from '../src/model/downloads'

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

  it('moves files added with + into their film, whatever their names say', () => {
    const library = buildLibrary([
      entry('Movies/Sintel (2010)/Sintel.2010.mkv', 9),
      entry('Movies/Sintel (2010)/Other.Release.2019.1080p.mkv', 12),
      entry('Movies/Tears of Steel (2012)/Tears.mkv', 4)
    ], root)
    expect(library.items.map((item) => item.key)).toEqual(['movie:other release:2019', 'movie:sintel:2010', 'movie:tears of steel:2012'])
    expect(assignFiles(library, {})).toBe(library)
    const title = { key: 'movie:sintel:2010', title: 'Sintel', year: 2010 }
    const assigned = assignFiles(library, { [`${root}/Movies/Sintel (2010)/Other.Release.2019.1080p.mkv`]: { title } })
    expect(assigned.items.map((item) => item.key)).toEqual(['movie:sintel:2010', 'movie:tears of steel:2012'])
    expect(assigned.byKey.get('movie:sintel:2010')?.files.map((file) => file.path.split('/').pop())).toEqual(['Other.Release.2019.1080p.mkv', 'Sintel.2010.mkv'])
    expect(assigned.byKey.get('movie:sintel:2010')?.addedAt).toBe(12)
    const fresh = assignFiles(library, { [`${root}/Movies/Tears of Steel (2012)/Tears.mkv`]: { title: { key: 'movie:new film:', title: 'New Film', year: null } } })
    expect(fresh.byKey.get('movie:new film:')).toMatchObject({ kind: 'movie', title: 'New Film', year: null })
    expect(fresh.byKey.has('movie:tears of steel:2012')).toBe(false)
  })

  it('pairs picked files with the paths the import created', () => {
    expect(pairImported(['a.mkv', 'b.mkv', 'a.mkv', 'c (2).mp4'], ['L/a.mkv', 'L/a (1).mkv', 'L/c (2) (1).mp4'])).toEqual(['L/a.mkv', null, 'L/a (1).mkv', 'L/c (2) (1).mp4'])
  })
})
