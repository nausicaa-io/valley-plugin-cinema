import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createMockValleyApi } from '@valley/plugin-testkit'
import { register } from '../src/index'
import { DEFAULT_SETTINGS, REGIONS, normalizeSettings } from '../src/model/settings'
import { BROWSE_SHELVES, HOME_SHELVES } from '../src/ui/shelves'
import { FOOTER_ITEMS } from '../src/ui/footer'

const root = process.cwd()
const json = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'))
const manifest = json('manifest.json')
const config = json('config.json')
const LOCALES = ['en', 'de', 'es', 'fr', 'zh-CN'] as const
const catalogs = Object.fromEntries(LOCALES.map((locale) => [locale, json(`locales/${locale}.json`) as Record<string, string>]))

function sources(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name)
    return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) ? [path] : []
  })
}
const code = sources(join(root, 'src')).map((file) => readFileSync(file, 'utf8')).join('\n')
const uiCode = sources(join(root, 'src')).filter((file) => !file.includes('/backend/')).map((file) => readFileSync(file, 'utf8')).join('\n')

describe('package declarations', () => {
  it('declares exactly the capabilities the code uses', () => {
    expect(config.permissions.network).toEqual({ hosts: ['api.themoviedb.org', 'image.tmdb.org'] })
    expect(config.permissions.credentials).toBe(true)
    expect(config.permissions.storage).toEqual({ realm: true })
    expect(config.permissions.cache.namespaces.map((entry: { id: string }) => entry.id)).toEqual(['api', 'images'])
    expect(config.runtime).toEqual({ ui: 'runtime/index.js', backend: 'runtime/backend.js' })
    expect(config.provides).toEqual([{ id: 'metadataPanel.segment', kind: 'extension', version: '1.0.0' }, { id: 'workspace.details', kind: 'extension', version: '1.0.0' }, { id: 'workspace.surface', kind: 'extension', version: '1.0.0' }, { id: 'workspace.bookmark', kind: 'service', version: '1.0.0' }])
    // The trailer player is a browser guest (YouTube embed) inside the Cinema page.
    expect(config.drivers).toEqual(['browser'])
    // Without the browser permission the host refuses the guest's session and the player stays black (22 Nov).
    expect(config.permissions.browser).toEqual({})
    expect(config.indexState).toBe('scoped')
    expect(code).not.toMatch(/window\.valley|indexEntries/)
    // The only driver call closes the trailer guest, which the host keeps alive after unmount (23 Nov).
    expect(code.replace(/api\.drivers\.browser\.close\(/g, '')).not.toMatch(/api\.drivers\b/)
    // The credential and every request stay in the backend.
    expect(uiCode).not.toMatch(/api\.network|credentials\.|api\.themoviedb\.org|image\.tmdb\.org/)
  })

  it('registers the declared views and commands, and releases them', async () => {
    const mock = createMockValleyApi({ manifest: { id: 'cinema', indexState: 'scoped' } })
    const dispose = register(mock.api)
    for (const view of [config.uiSlots.left_sidebar, config.uiSlots.main_workspace, config.settingsView]) expect(mock.api.registerView).toHaveBeenCalledWith(view, expect.any(Function))
    const ids = mock.commands.map((command) => command.id).sort()
    expect(ids).toEqual(['open', 'show', 'show-library'])
    expect(ids).toContain(config.panelCommand)
    for (const command of mock.commands) {
      expect(catalogs.en[command.labelKey!]).toBe(command.label)
      expect(command.hotkey).toBeUndefined()
    }
    await dispose()
    expect(mock.commands).toHaveLength(0)
  })

  it('declares every preference with the defaults the code uses', () => {
    const fields = config.settingsSchema.fields as Array<{ key: string; default: unknown; labelKey: string; descriptionKey: string }>
    const defaults = Object.fromEntries(fields.filter((field) => field.key !== 'tabRoutes').map((field) => [field.key, field.default]))
    // Only JSON-schema keywords Valley's manifest validator accepts (maxProperties made 1.1.0 an invalid install, 22 Nov).
    const ALLOWED = new Set(['type', 'enum', 'minimum', 'maximum', 'minLength', 'maxLength', 'items', 'maxItems', 'properties', 'required', 'additionalProperties', 'anyOf'])
    const keywords = (schema: Record<string, unknown>): string[] => Object.entries(schema).flatMap(([key, value]) => [key, ...(key === 'properties' && value && typeof value === 'object' ? Object.values(value as Record<string, Record<string, unknown>>).flatMap(keywords) : key === 'items' && value && typeof value === 'object' ? keywords(value as Record<string, unknown>) : [])])
    for (const field of config.settingsSchema.fields as Array<{ key: string; schema?: Record<string, unknown> }>) for (const keyword of field.schema ? keywords(field.schema) : []) expect(ALLOWED.has(keyword), `${field.key}: ${keyword}`).toBe(true)
    // tabRoutes is view state (each tab's page), kept beside the preferences.
    expect(fields.map((field) => field.key)).toContain('tabRoutes')
    expect(Object.keys(defaults).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort())
    expect(normalizeSettings(defaults)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS)
    for (const field of fields) {
      expect(catalogs.en[field.labelKey], field.key).toBeTruthy()
      expect(catalogs.en[field.descriptionKey], field.key).toBeTruthy()
    }
  })

  it('offers every region by its name, the default among them (8 Dec)', () => {
    expect(new Set(REGIONS).size).toBe(REGIONS.length)
    expect(REGIONS).toContain(DEFAULT_SETTINGS.region)
    const names = new Intl.DisplayNames(['en'], { type: 'region' })
    for (const code of REGIONS) expect(names.of(code), code).not.toBe(code)
  })
})

describe('locale catalogs', () => {
  it('are complete in all five languages, with matching placeholders', () => {
    const keys = Object.keys(catalogs.en).sort()
    const placeholders = (value: string) => (value.match(/\{\{[^}]+\}\}/g) ?? []).sort().join(',')
    for (const locale of LOCALES) {
      expect(Object.keys(catalogs[locale]).sort(), locale).toEqual(keys)
      for (const key of keys) {
        expect(catalogs[locale][key].trim(), `${locale}.${key}`).not.toBe('')
        expect(placeholders(catalogs[locale][key]), `${locale}.${key}`).toBe(placeholders(catalogs.en[key]))
        expect(catalogs[locale][key], `${locale}.${key}`).not.toMatch(/�/)
      }
    }
    expect(catalogs.en['manifest.name']).toBe(manifest.name)
    expect(catalogs.en['manifest.description']).toBe(manifest.description)
    expect(catalogs.de['nav.myList']).toBe('Meine Liste')
    expect(catalogs.de['settings.region.description']).toContain('Land für')
  })

  it('has an English text for every key the code asks for', () => {
    const literal = [...code.matchAll(/uiText\(\s*'([^'$]+)'/g)].map((match) => match[1])
    const plurals = [...code.matchAll(/plural\(\s*'([^']+)'/g)].flatMap((match) => [`${match[1]}.one`, `${match[1]}.other`])
    const templated = [
      ...[...HOME_SHELVES, ...BROWSE_SHELVES.movie, ...BROWSE_SHELVES.tv].map((shelf) => shelf.label),
      ...['all', 'movie', 'tv', 'unmatched'].map((filter) => `library.${filter}`),
      ...['UNAUTHORIZED', 'NOT_FOUND', 'NO_CREDENTIAL'].map((code) => `error.${code}`),
      ...['invalid', 'rejected', 'network'].map((reason) => `settings.key.${reason}`),
      ...['stream', 'rent', 'buy'].map((kind) => `properties.provider.${kind}`),
      ...FOOTER_ITEMS.map((item) => `footer.${item}`),
      'properties.department.Acting', 'properties.department.Creator',
      ...['Directing', 'Writing', 'Production', 'Camera', 'Editing', 'Sound', 'Art', 'CostumeMakeUp', 'VisualEffects', 'Crew', 'Lighting'].map((department) => `properties.department.${department}`)
    ]
    for (const key of [...literal, ...plurals, ...templated]) expect(catalogs.en[key], key).toBeTruthy()
  })

  it('credits TMDB as its terms ask and says realm, never the older word', () => {
    for (const locale of LOCALES) expect(catalogs[locale].attribution).toMatch(/TMDB/)
    const everything = [code, ...LOCALES.map((locale) => JSON.stringify(catalogs[locale]))].join('\n')
    expect(everything).not.toMatch(new RegExp(`\\b${'va'}${'ult'}s?\\b`, 'i'))
  })
})

describe('manifest identity', () => {
  it('belongs to the nausicaa publisher under MIT', () => {
    expect(manifest).toMatchObject({ apiVersion: 5, id: 'cinema', name: 'Cinema', version: json('package.json').version, author: ['nausicaa'], authorUrl: ['https://github.com/nausicaa-io'], license: 'MIT' })
    expect(readFileSync(join(root, 'LICENSE'), 'utf8')).toMatch(/Copyright \(c\) 2026 nausicaa/)
  })
})
