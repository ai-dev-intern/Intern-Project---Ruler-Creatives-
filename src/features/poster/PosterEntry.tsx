import { lazy, Suspense, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { SavedPoster } from '@/types/poster'
import { PosterImage } from './PosterImage'
import './poster.css'

const PosterDesigner = lazy(() => import('./PosterDesigner'))

export function PosterEntry({
  poster,
  attached = false,
  canAttach = false,
  hasImage = false,
  message = '',
  disabled = false,
  onSave,
}: {
  poster?: SavedPoster
  attached?: boolean
  canAttach?: boolean
  hasImage?: boolean
  message?: string
  disabled?: boolean
  onSave: (
    poster: SavedPoster,
    attach: boolean,
    attachment?: { media: string; mediaName: string },
  ) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    requestAnimationFrame(() => trigger.current?.focus())
  }
  return (
    <section className="poster-entry" aria-label="Post poster">
      <div className="actions">
        <Button ref={trigger} variant="outline" disabled={disabled} onClick={() => setOpen(true)}>
          <ImagePlus size={16} /> {poster ? 'Edit poster' : 'Create poster'}
        </Button>
      </div>
      {poster && (
        <>
          <small role="status">
            {attached ? 'Poster attached to this post' : 'Poster saved with the draft'}
          </small>
          <PosterImage asset={poster.asset} alt={attached ? 'Attached poster' : 'Saved poster'} />
        </>
      )}
      {message && <small className="muted">{message}</small>}
      {open && (
        <Suspense fallback={<p role="status">Opening Poster Designer…</p>}>
          <PosterDesigner
            poster={poster}
            attached={attached}
            canAttach={canAttach}
            hasImage={hasImage}
            message={message}
            onClose={close}
            onSave={async (next, attach, attachment) => {
              await onSave(next, attach, attachment)
              close()
            }}
          />
        </Suspense>
      )}
    </section>
  )
}
