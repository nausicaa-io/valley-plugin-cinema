import { describe, expect, it } from 'vitest'
import { mergeState, normalizeState, toggleListed } from '../src/model/state'

const sintel = { media: 'movie' as const, id: 45745, title: 'Sintel', year: '2010', poster: '/p.jpg', backdrop: null }

describe('saved state', () => {
  it('keeps only valid, unique entries and matches', () => {
    const state = normalizeState({
      myList: [{ ...sintel, addedAt: 4 }, { ...sintel, addedAt: 5 }, { media: 'person', id: 1, title: 'X' }, { ...sintel, id: 7, poster: '../../etc' }],
      matches: { 'movie:sintel:2010': { ...sintel, manual: true }, 'tv:none': null, 'bad': sintel, 'movie:broken': { id: 'x' } }
    })
    expect(state.myList).toEqual([{ ...sintel, addedAt: 4 }, { ...sintel, id: 7, poster: null, addedAt: 0 }])
    expect(state.matches).toEqual({ 'movie:sintel:2010': { ...sintel, manual: true }, 'tv:none': null })
    expect(normalizeState('nonsense')).toEqual({ myList: [], matches: {} })
  })

  it('toggles a title on the list, newest first', () => {
    const once = toggleListed({ myList: [], matches: {} }, sintel, 9)
    expect(once.myList).toEqual([{ ...sintel, addedAt: 9 }])
    expect(toggleListed(once, sintel).myList).toEqual([])
  })

  it('lays local changes over another window’s save', () => {
    const remote = { myList: [{ ...sintel, id: 1, addedAt: 1 }], matches: { 'tv:a': null, 'tv:b': null } }
    const local = { myList: [{ ...sintel, addedAt: 2 }], matches: { 'tv:a': { ...sintel, media: 'tv' as const } } }
    expect(mergeState(remote, local, false, new Set(['tv:a']))).toEqual({ myList: remote.myList, matches: { 'tv:a': local.matches['tv:a'], 'tv:b': null } })
    expect(mergeState(remote, local, true, new Set(['tv:b']))).toEqual({ myList: local.myList, matches: { 'tv:a': null } })
  })
})
