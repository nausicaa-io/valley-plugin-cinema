import type { ReactElement } from 'react'
import type { PluginBrowserGuestEvent } from '@valley/plugin-sdk'
import { React, api } from '../runtime'
import { uiText } from '../localization'
import { currentStore } from '../data/store'
import { useStoreValue } from './hooks'
import { External, X } from './icons'

export const TRAILER_PARTITION = 'persist:cinema-trailers'
/** YouTube's embedded player refuses to start without a referring page (error 153); the same referrer Valley's web embeds use. */
export const TRAILER_REFERRER = 'https://localhost/'

export const trailerEmbedUrl = (key: string): string => `https://www.youtube.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&playsinline=1`
export const trailerWatchUrl = (key: string): string => `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`

/** The trailer of the tab's title, playing over the Cinema page in a browser guest; Escape, × or a click beside it closes it. */
export function TrailerOverlay({ instanceId }: { instanceId: string }): ReactElement | null {
  const store = currentStore()
  // Only this tab's trailer: one opening in another tab never redraws this page.
  const trailer = useStoreValue((value) => (value.trailer?.instanceId === instanceId ? value.trailer : null))
  const frame = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!trailer || trailer.instanceId !== instanceId) return
    const doc = frame.current?.ownerDocument ?? document
    const onKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') { event.preventDefault(); store.closeTrailer() } }
    doc.addEventListener('keydown', onKey)
    return () => doc.removeEventListener('keydown', onKey)
  }, [trailer, instanceId])
  if (!trailer || trailer.instanceId !== instanceId) return null
  return (
    <div className="cn-trailer" role="dialog" aria-label={uiText('trailer.label', { title: trailer.title })} onClick={(event) => { if (event.target === event.currentTarget) store.closeTrailer() }}>
      <div className="cn-trailer-box" ref={frame}>
        <div className="cn-trailer-bar">
          <span className="cn-trailer-title">{trailer.title}</span>
          <button type="button" className="cn-trailer-btn" title={uiText('trailer.youtube')} aria-label={uiText('trailer.youtube')} onClick={(event) => void api.files.openExternalUrl(trailerWatchUrl(trailer.key), event.metaKey || event.ctrlKey ? { newTab: true } : undefined)}><External /></button>
          <button type="button" className="cn-trailer-btn" title={uiText('trailer.close')} aria-label={uiText('trailer.close')} onClick={() => store.closeTrailer()}><X /></button>
        </div>
        <div className="cn-trailer-video">
          <TrailerVideo key={trailer.key} instanceId={instanceId} trailerKey={trailer.key} />
        </div>
      </div>
    </div>
  )
}

/** The host keeps a browser guest alive after its view unmounts, so closing the overlay closes the guest too; otherwise the trailer keeps playing unseen (23 Nov). */
function TrailerVideo({ instanceId, trailerKey }: { instanceId: string, trailerKey: string }): ReactElement {
  const guestId = React.useRef<string | null>(null)
  const closed = React.useRef(false)
  const track = React.useCallback((event: PluginBrowserGuestEvent): void => {
    if (!event.guestId) return
    if (closed.current) { void api.drivers.browser.close(event.guestId); return }
    guestId.current = event.guestId
  }, [])
  React.useEffect(() => () => {
    closed.current = true
    if (guestId.current) void api.drivers.browser.close(guestId.current)
    guestId.current = null
  }, [])
  return <api.ui.BrowserGuest instanceId={`cinema-trailer-${instanceId}`} src={trailerEmbedUrl(trailerKey)} partition={TRAILER_PARTITION} httpReferrer={TRAILER_REFERRER} height="100%" onReady={track} onEvent={track} />
}
