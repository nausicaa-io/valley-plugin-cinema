import * as React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { initRuntime } from '../src/runtime'
import { initLocalization } from '../src/localization'
import { disposeStore, getStore } from '../src/data/store'
import { ageOn, knownForCredits, toEpisodeDetail, toPerson } from '../src/model/tmdb'
import { Page } from '../src/ui/Page'
import { episodeCrew } from '../src/ui/EpisodePage'
import { FOOTER_DEFAULTS, footerSnapshot } from '../src/ui/footer'
import { trailerEmbedUrl } from '../src/ui/Trailer'

const ROOT = '.archive/entertainment'
const PERSON = {
  id: 1, name: 'Halina Reijn', biography: 'Dutch actress and director.', birthday: '1975-11-10', deathday: null, place_of_birth: 'Amsterdam, Netherlands', known_for_department: 'Acting', profile_path: '/halina.jpg', also_known_as: ['H. Reijn'], imdb_id: 'nm0718981',
  combined_credits: {
    cast: [
      { id: 45745, media_type: 'movie', title: 'Sintel', release_date: '2010-09-30', character: 'Sintel', vote_count: 900, poster_path: '/s.jpg' },
      { id: 45745, media_type: 'movie', title: 'Sintel', release_date: '2010-09-30', character: 'Narrator', vote_count: 900 },
      { id: 77, media_type: 'movie', title: 'Black Book', release_date: '2006-09-01', character: 'Ronnie', vote_count: 3000 },
      { id: 99, media_type: 'tv', name: 'Late Show', first_air_date: '2015-01-01', character: 'Herself', vote_count: 5000, genre_ids: [10767] }
    ],
    crew: [{ id: 88, media_type: 'movie', title: 'Bodies Bodies Bodies', release_date: '2022-08-05', job: 'Director', department: 'Directing', vote_count: 1500 }]
  }
}
const SHOW = { id: 37680, name: 'Pioneer One', first_air_date: '2010-06-16', seasons: [{ season_number: 1, name: 'Season 1', episode_count: 2 }], created_by: [{ id: 5, name: 'Josh Bernhard' }], credits: { cast: [{ id: 1, name: 'Halina Reijn', character: 'Agent' }] } }
const EPISODE = { season_number: 1, episode_number: 1, name: 'Earthfall', air_date: '2010-06-16', runtime: 34, vote_average: 7.4, vote_count: 12, still_path: '/still.jpg', guest_stars: [{ id: 9, name: 'Guest Person', character: 'Pilot' }], crew: [{ id: 5, name: 'Josh Bernhard', job: 'Writer', department: 'Writing' }, { id: 6, name: 'Bracey Smith', job: 'Director', department: 'Directing' }, { id: 6, name: 'Bracey Smith', job: 'Editor', department: 'Editing' }], videos: { results: [{ site: 'YouTube', type: 'Trailer', key: 'pioneer01xx' }] } }

describe('people and episodes', () => {
  it('reads a person with one entry per title and every role, newest first', () => {
    const person = toPerson(PERSON)!
    expect(person).toMatchObject({ name: 'Halina Reijn', birthday: '1975-11-10', deathday: '', placeOfBirth: 'Amsterdam, Netherlands', imdbId: 'nm0718981' })
    expect(person.acting.map((credit) => [credit.title, credit.roles])).toEqual([['Late Show', ['Herself']], ['Sintel', ['Sintel', 'Narrator']], ['Black Book', ['Ronnie']]])
    expect(person.crew.map((credit) => [credit.title, credit.department])).toEqual([['Bodies Bodies Bodies', 'Directing']])
    // Known for leaves out talk shows and ranks by votes.
    expect(knownForCredits(person).map((credit) => credit.title)).toEqual(['Black Book', 'Sintel'])
    expect(ageOn('1975-11-10', '2026-11-09')).toBe(50)
    expect(ageOn('1975-11-10', '2026-11-10')).toBe(51)
    expect(toPerson({ id: 1 })).toBeNull()
  })

  it('reads an episode with guest stars, crew and its trailer', () => {
    const episode = toEpisodeDetail(EPISODE, 37680)!
    expect(episode).toMatchObject({ showId: 37680, season: 1, episode: 1, name: 'Earthfall', rating: 7.4, trailer: 'pioneer01xx' })
    expect(episode.guestStars).toEqual([{ id: 9, name: 'Guest Person', role: 'Pilot', profile: null }])
    expect(episodeCrew(episode.crew).map((person) => [person.name, person.role])).toEqual([['Bracey Smith', 'Director, Editor'], ['Josh Bernhard', 'Writer']])
    expect(trailerEmbedUrl('pioneer01xx')).toBe('https://www.youtube.com/embed/pioneer01xx?autoplay=1&rel=0&playsinline=1')
  })
})

let mock: ReturnType<typeof createMockValleyApi> | null = null
afterEach(async () => { cleanup(); await disposeStore(); mock = null })

function setup() {
  mock = createMockValleyApi({
    manifest: { id: 'cinema', indexState: 'scoped' },
    indexEntries: [{ relPath: `${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, title: 'x', kind: 'file', mtimeMs: 1, size: 2048 }] as never,
    settings: { libraryPath: ROOT },
    overrides: {
      backend: {
        call: vi.fn(async (method: string, payload: { path: string }) => {
          if (method === 'tmdb.state') return { state: 'ok' }
          if (method === 'tmdb.image') return { base64: 'AAAA', mime: 'image/jpeg' }
          if (method !== 'tmdb.get') return null
          if (payload.path === 'search/tv') return { results: [{ ...SHOW, media_type: 'tv' }] }
          if (payload.path === 'tv/37680') return SHOW
          if (payload.path === 'tv/37680/season/1') return { season_number: 1, episodes: [{ episode_number: 1, name: 'Earthfall' }, { episode_number: 2, name: 'The Man From Mars' }] }
          if (payload.path === 'tv/37680/season/1/episode/1') return EPISODE
          if (payload.path === 'person/1') return PERSON
          return { results: [] }
        })
      }
    } as never
  })
  initRuntime(mock.api)
  initLocalization(mock.api)
  return getStore(mock.api)
}
const navigation = { setController: vi.fn() }

describe('person, episode and trailer pages', () => {
  it('opens a cast member from a title, with portrait, facts, biography and filmography', async () => {
    const store = setup()
    store.navigation.reset('main', { page: 'title', media: 'tv', id: 37680 })
    render(<Page navigation={navigation} />)
    fireEvent.click(await screen.findByTitle('Halina Reijn'))
    expect(store.navigation.route('main')).toEqual({ page: 'person', id: 1 })
    expect(await screen.findByText('Dutch actress and director.')).toBeInTheDocument()
    expect(screen.getByText('Amsterdam, Netherlands')).toBeInTheDocument()
    expect(screen.getByText('Known for')).toBeInTheDocument()
    expect(screen.getAllByText('Black Book').length).toBeGreaterThan(0)
    expect(screen.getAllByText('2010 · Sintel, Narrator').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Bodies Bodies Bodies').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: /^Films/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /^Series/ })).toBeInTheDocument()
    await waitFor(() => expect(mock!.api.workspace.setMainTabTitle).toHaveBeenLastCalledWith('Halina Reijn', undefined))
  })

  it('opens an episode from the season list, plays the library file and the trailer in place', async () => {
    const store = setup()
    await waitFor(() => expect(store.state.matches['tv:pioneer one']).toBeTruthy())
    store.navigation.reset('main', { page: 'title', media: 'tv', id: 37680 })
    render(<Page navigation={navigation} />)
    fireEvent.click(await screen.findByText('1. Earthfall'))
    expect(store.navigation.route('main')).toEqual({ page: 'episode', id: 37680, season: 1, episode: 1 })
    expect(await screen.findByText('Guest Person')).toBeInTheDocument()
    expect(screen.getByText('Bracey Smith')).toBeInTheDocument()
    expect(screen.getByText(/S01E02 · The Man From Mars/)).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: /Play S01E01/ })[0])
    expect(mock!.api.workspace.openFile).toHaveBeenCalledWith(`${ROOT}/Series/Pioneer One/Season 1/Pioneer One S01E01.mkv`, undefined, undefined)
    fireEvent.click(screen.getByRole('button', { name: 'Trailer' }))
    expect(await screen.findByRole('dialog', { name: 'Trailer: Earthfall' })).toBeInTheDocument()
    expect(store.trailer).toMatchObject({ key: 'pioneer01xx', instanceId: 'main' })
    fireEvent.click(screen.getByRole('button', { name: 'Close trailer' }))
    expect(screen.queryByRole('dialog')).toBeNull()

    const footer = footerSnapshot(store, store.navigation.route('main'))
    expect(footer.title.text).toBe('Pioneer One · S01E01 · Earthfall')
    expect(footer.rating.text).toBe('★ 7.4')
    expect(footer.play).toEqual({ text: 'Play' })
    expect(footer.libraryEpisodes).toEqual({ text: 'Episodes · 1', value: 1 })
    // Info shows a text item as it is: the bare value, named in the footer by its icon.
    expect(footer.tmdb).toEqual({ text: 'Connected', visual: { kind: 'icon', name: 'globe' } })
    expect(footer.librarySize).toMatchObject({ visual: { kind: 'icon', name: 'hard-drive' } })
    expect(footer.librarySize.text).toMatch(/^[\d.,]+ [KMGT]?B$/)
    expect(FOOTER_DEFAULTS).toEqual(['title', 'rating', 'inLibrary', 'libraryTitles'])
  })
})
