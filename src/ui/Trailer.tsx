import type { ReactElement } from 'react'
import { React, api } from '../runtime'
import { uiText } from '../localization'
import { useStore } from './hooks'
import { External, X } from './icons'

export const TRAILER_PARTITION = 'persist:cinema-trailers'
/** YouTube's embedded player refuses to start without a referring page (error 153); the same referrer Valley's web embeds use. */
export const TRAILER_REFERRER = 'https://localhost/'

export const trailerEmbedUrl = (key: string): string => `https://www.youtube.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0&playsinline=1`
export const trailerWatchUrl = (key: string): string => `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`

/** The trailer of the tab's title, playing over the Cinema page in a browser guest; Escape, × or a click beside it closes it. */
export function TrailerOverlay({ instanceId }: { instanceId: string }): ReactElement | null {
  const store = useStore()
  const trailer = store.trailer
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
          <api.ui.BrowserGuest instanceId={`cinema-trailer-${instanceId}`} src={trailerEmbedUrl(trailer.key)} partition={TRAILER_PARTITION} httpReferrer={TRAILER_REFERRER} height="100%" />
        </div>
      </div>
    </div>
  )
}
