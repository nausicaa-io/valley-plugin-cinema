import { describe, expect, it } from 'vitest'
import { cleanTitle, isVideo, normalizeKey, parseVideoPath, titleAndYear } from '../src/model/filename'

describe('local file names', () => {
  it('reads films named the usual ways', () => {
    expect(parseVideoPath('Big Buck Bunny (2008).mkv')).toEqual({ kind: 'movie', title: 'Big Buck Bunny', year: 2008 })
    expect(parseVideoPath('Tears.of.Steel.2012.1080p.WEB-DL.x264.mp4')).toEqual({ kind: 'movie', title: 'Tears of Steel', year: 2012 })
    expect(parseVideoPath('Movies/Sintel (2010)/movie.mkv')).toEqual({ kind: 'movie', title: 'Sintel', year: 2010 })
    expect(parseVideoPath('Movies/Sintel (2010)/Sintel.2010.720p.mkv')).toEqual({ kind: 'movie', title: 'Sintel', year: 2010 })
    expect(parseVideoPath('Nosferatu.mp4')).toEqual({ kind: 'movie', title: 'Nosferatu', year: null })
  })

  it('keeps a leading number that is part of the title', () => {
    expect(titleAndYear('2001 A Space Odyssey (1968)')).toEqual({ title: '2001 A Space Odyssey', year: 1968 })
    expect(titleAndYear('1917 (2019)')).toEqual({ title: '1917', year: 2019 })
    expect(titleAndYear('1917')).toEqual({ title: '1917', year: null })
  })

  it('reads episodes from SxxEyy, 1x02 and numbered files in season folders', () => {
    expect(parseVideoPath('Series/Pioneer One/Season 1/Pioneer One S01E02 Graveyard.mkv')).toEqual({ kind: 'episode', show: 'Pioneer One', year: null, season: 1, episode: 2, name: 'Graveyard' })
    expect(parseVideoPath('Pioneer.One.1x03.mp4')).toMatchObject({ kind: 'episode', show: 'Pioneer One', season: 1, episode: 3 })
    expect(parseVideoPath('Series/Pioneer One/Season 2/04 - Sunrise.mkv')).toEqual({ kind: 'episode', show: 'Pioneer One', year: null, season: 2, episode: 4, name: 'Sunrise' })
    expect(parseVideoPath('Serien/Kleine Welt (2019)/Staffel 1/S01E05.mkv')).toMatchObject({ kind: 'episode', show: 'Kleine Welt', year: 2019, season: 1, episode: 5 })
  })

  it('cleans release names and groups titles by a punctuation-free key', () => {
    expect(cleanTitle('The_Kid [restored].1921')).toBe('The Kid 1921')
    expect(normalizeKey('Amélie & Co.')).toBe(normalizeKey('amelie and co'))
    expect(isVideo('a/b.MKV')).toBe(true)
    expect(isVideo('a/b.srt')).toBe(false)
    expect(parseVideoPath('notes.md')).toBeNull()
  })
})
