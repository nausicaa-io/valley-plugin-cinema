import type { ReactElement } from 'react'
import { React, api } from '../runtime'
import { uiText } from '../localization'
import { normalizeFolder } from '../model/library'
import { REGIONS } from '../model/settings'
import { labelOrder, regionName } from './format'
import { useLanguage, useStoreData } from './hooks'

type SaveResult = { ok: true } | { ok: false; reason: 'invalid' | 'rejected' | 'network' }

/**
 * Settings → Cinema: the TMDB credential (kept in Valley's credential store,
 * never in settings, and tried against TMDB before it is kept), region and
 * adult titles, then the library folder.
 */
export function Settings(): ReactElement {
  const { Section, Row, Toggle, SelectField } = api.ui.settings
  const store = useStoreData()
  const settings = store.settings
  const keyInput = React.useRef<HTMLInputElement>(null)
  const folderInput = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState<{ text: string; error: boolean } | null>(null)
  const [replacing, setReplacing] = React.useState(false)
  const keySaved = store.credential === 'ok'
  const editingKey = !keySaved || replacing
  React.useEffect(() => { if (replacing) keyInput.current?.focus() }, [replacing])

  const saveKey = async (): Promise<void> => {
    const value = keyInput.current?.value.trim() ?? ''
    if (!value) return
    setBusy(true)
    setMessage(null)
    try {
      const result = await api.backend.call<SaveResult>('tmdb.setCredential', { value })
      if (result.ok) {
        if (keyInput.current) keyInput.current.value = ''
        setReplacing(false)
        setMessage({ text: uiText('settings.key.saved'), error: false })
        await store.refreshCredential()
      } else {
        setMessage({ text: uiText(`settings.key.${result.reason}`), error: true })
      }
    } catch {
      setMessage({ text: uiText('settings.key.network'), error: true })
    } finally {
      setBusy(false)
    }
  }
  const removeKey = async (): Promise<void> => {
    setBusy(true)
    try {
      await api.backend.call('tmdb.clearCredential')
      setMessage({ text: uiText('settings.key.removed'), error: false })
      await store.refreshCredential()
    } finally {
      setBusy(false)
    }
  }
  const commitFolder = (): void => {
    const value = normalizeFolder(folderInput.current?.value ?? '')
    if (folderInput.current) folderInput.current.value = value
    if (value !== settings.libraryPath) void api.settings.set('libraryPath', value)
  }
  const language = useLanguage()
  const regionOptions = React.useMemo(() => {
    const codes: string[] = [...REGIONS]
    if (!codes.includes(settings.region)) codes.push(settings.region)
    const order = labelOrder()
    return codes.map((code) => ({ value: code, label: regionName(code) })).sort((a, b) => order.compare(a.label, b.label))
  }, [settings.region, language])
  const status = store.credential === 'ok' ? uiText('settings.key.stateOk') : store.credential === 'unreadable' ? uiText('settings.key.stateUnreadable') : store.credential === 'checking' ? uiText('grid.loading') : uiText('settings.key.stateAbsent')
  const library = store.library

  return (
    <>
      <Section title={uiText('settings.section.tmdb')}>
        <Row title={uiText('settings.key.title')} description={<>{uiText('settings.key.description')} <span className={store.credential === 'ok' ? 'cn-settings-ok' : 'cn-settings-muted'}>{status}</span></>} />
        <div className="cn-settings-key">
          {editingKey ? (
            <>
              <input
                ref={keyInput}
                className="cn-settings-input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                placeholder={keySaved ? uiText('settings.key.replace') : uiText('settings.key.placeholder')}
                aria-label={uiText('settings.key.title')}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void saveKey()
                  if (event.key === 'Escape' && keySaved) setReplacing(false)
                }}
                disabled={busy}
              />
              <button type="button" className="cn-settings-button primary" onClick={() => void saveKey()} disabled={busy}>{uiText('settings.key.save')}</button>
              {keySaved && <button type="button" className="cn-settings-button" onClick={() => setReplacing(false)} disabled={busy}>{uiText('settings.key.cancel')}</button>}
            </>
          ) : (
            <>
              <div className="cn-settings-key-saved" aria-label={uiText('settings.key.title')}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>{uiText('settings.key.savedState')}</span>
                <span className="cn-settings-key-dots" aria-hidden="true">••••••••••••</span>
              </div>
              <button type="button" className="cn-settings-button" onClick={() => { setMessage(null); setReplacing(true) }} disabled={busy}>{uiText('settings.key.change')}</button>
              <button type="button" className="cn-settings-button" onClick={() => void removeKey()} disabled={busy}>{uiText('settings.key.remove')}</button>
            </>
          )}
        </div>
        {message && <p className={message.error ? 'settings-path-error cn-settings-message' : 'cn-settings-message'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
        <Row title={uiText('settings.region.title')} description={uiText('settings.region.description')}>
          <SelectField className="cn-settings-region" value={settings.region} options={regionOptions} ariaLabel={uiText('settings.region.title')} onChange={(value) => { if (value !== settings.region) void api.settings.set('region', value) }} />
        </Row>
        <Row title={uiText('settings.includeAdult.title')} description={uiText('settings.includeAdult.description')}>
          <Toggle checked={settings.includeAdult} label={uiText('settings.includeAdult.title')} onChange={(checked) => void api.settings.set('includeAdult', checked)} />
        </Row>
        <p className="cn-settings-attribution">{uiText('attribution')}</p>
      </Section>
      <Section title={uiText('settings.section.library')}>
        <Row
          title={uiText('settings.libraryPath.title')}
          description={<>{uiText('settings.libraryPath.description')} <span className="cn-settings-count">{store.indexStatus === 'loading' ? uiText('library.loading') : uiText('settings.libraryPath.count', { videos: library.videoCount, titles: library.items.length })}</span></>}
        >
          <input ref={folderInput} className="cn-settings-input cn-settings-folder" defaultValue={settings.libraryPath} spellCheck={false} aria-label={uiText('settings.libraryPath.title')} onBlur={commitFolder} onKeyDown={(event) => { if (event.key === 'Enter') commitFolder() }} />
        </Row>
        <p className="cn-settings-hint">{uiText('settings.libraryPath.hint')}</p>
      </Section>
    </>
  )
}
