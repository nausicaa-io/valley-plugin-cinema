import { describe, expect, it } from 'vitest'
import { mergeState, normalizeState, toggleListed, withFileInfo } from '../src/model/state'

const sintel = { media: 'movie' as const, id: 45745, title: 'Sintel', year: '2010', poster: '/p.jpg', backdrop: null }

describe('saved state', () => {
  it('keeps only valid, unique entries and matches', () => {
    const state = normalizeState({
      myList: [{ ...sintel, addedAt: 4 }, { ...sintel, addedAt: 5 }, { media: 'person', id: 1, title: 'X' }, { ...sintel, id: 7, poster: '../../etc' }],
      matches: { 'movie:sintel:2010': { ...sintel, manual: true }, 'tv:none': null, 'bad': sintel, 'movie:broken': { id: 'x' } }
    })
    expect(state.myList).toEqual([{ ...sintel, addedAt: 4 }, { ...sintel, id: 7, poster: null, addedAt: 0 }])
    expect(state.matches).toEqual({ 'movie:sintel:2010': { ...sintel, manual: true }, 'tv:none': null })
    expect(normalizeState('nonsense')).toEqual({ myList: [], matches: {}, files: {} })
  })

  it('toggles a title on the list, newest first', () => {
    const once = toggleListed({ myList: [], matches: {}, files: {} }, sintel, 9)
    expect(once.myList).toEqual([{ ...sintel, addedAt: 9 }])
    expect(toggleListed(once, sintel).myList).toEqual([])
  })

  it('lays local changes over another window’s save', () => {
    const remote = { myList: [{ ...sintel, id: 1, addedAt: 1 }], matches: { 'tv:a': null, 'tv:b': null }, files: {} }
    const local = { myList: [{ ...sintel, addedAt: 2 }], matches: { 'tv:a': { ...sintel, media: 'tv' as const } }, files: {} }
    expect(mergeState(remote, local, false, new Set(['tv:a']))).toEqual({ myList: remote.myList, matches: { 'tv:a': local.matches['tv:a'], 'tv:b': null }, files: {} })
    expect(mergeState(remote, local, true, new Set(['tv:b']))).toEqual({ myList: local.myList, matches: { 'tv:a': null }, files: {} })
  })

  it('keeps what each downloaded file is and merges only the files this window changed', () => {
    const title = { key: 'movie:sintel:2010', title: 'Sintel', year: 2010 }
    const state = normalizeState({ files: {
      'Lib/Movies/Sintel (2010)/a.mkv': { language: 'de', subtitles: 'en', note: '  4K  ', title },
      'Lib/b.mkv': { language: 'Deutsch', subtitles: 7, note: '' },
      '../escape.mkv': { language: 'de' },
      'Lib/c.mkv': { language: 'fr', title: { key: 'tv:x', title: 'X' } }
    } })
    expect(state.files).toEqual({
      'Lib/Movies/Sintel (2010)/a.mkv': { language: 'de', subtitles: 'en', note: '4K', title },
      'Lib/c.mkv': { language: 'fr', subtitles: '', note: '' }
    })
    const cleared = withFileInfo(state, 'Lib/c.mkv', { language: '', subtitles: '', note: '' })
    expect(Object.keys(cleared.files)).toEqual(['Lib/Movies/Sintel (2010)/a.mkv'])
    // Detaching drops only the film; language, subtitles and note stay.
    const detached = withFileInfo(state, 'Lib/Movies/Sintel (2010)/a.mkv', { ...state.files['Lib/Movies/Sintel (2010)/a.mkv']!, title: undefined })
    expect(detached.files['Lib/Movies/Sintel (2010)/a.mkv']).toEqual({ language: 'de', subtitles: 'en', note: '4K' })
    const remote = { ...state, files: { ...state.files, 'Lib/d.mkv': { language: 'it', subtitles: '', note: '' } } }
    const merged = mergeState(remote, cleared, false, new Set(), new Set(['Lib/c.mkv']))
    expect(Object.keys(merged.files).sort()).toEqual(['Lib/Movies/Sintel (2010)/a.mkv', 'Lib/d.mkv'])
  })
})
