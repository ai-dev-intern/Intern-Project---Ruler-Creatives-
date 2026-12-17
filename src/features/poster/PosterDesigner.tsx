import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/shared/ui'
import { services } from '@/services'
import { loadPosterAsset, posterAssetKey, storePosterAsset } from '@/services/media/posterAssets'
import type { Draft } from '@/types/content'
import { emptyPoster, type PosterPhoto, type SavedPoster } from '@/types/poster'
import { decodePhoto, preparePhoto } from './images'
import { MAX_PHOTOS, templateLabels } from './layout'
import { PosterStylePicker } from './PosterStylePicker'
import { exportPoster, renderPoster } from './render'
import './poster.css'

export default function PosterDesigner({
  poster,
  attached,
  canAttach,
  hasImage,
  message,
  onSave,
  onClose,
}: {
  poster?: SavedPoster
  attached: boolean
  canAttach: boolean
  hasImage?: boolean
  message: string
  onSave: (
    poster: SavedPoster,
    attach: boolean,
    attachment?: { media: string; mediaName: string },
  ) => Promise<void>
  onClose: () => void
}) {
  const [design, setDesign] = useState(() => poster?.design ?? emptyPoster)
  const [source, setSource] = useState(poster)
  const [savedDrafts, setSavedDrafts] = useState<Draft[]>()
  const [attach, setAttach] = useState(canAttach && (attached || (!poster && !hasImage)))
  const [images, setImages] = useState(new Map<string, HTMLImageElement>())
  const [loading, setLoading] = useState(Boolean(poster?.design.photos.length))
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [discard, setDiscard] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const localPhotos = useRef(new Map<string, Blob>())
  const missing = design.photos.some(({ asset }) => !images.has(asset))
  const dirty = design !== (poster?.design ?? emptyPoster) || (poster && attach !== attached)
  const canOutput = Boolean(
    design.headline.trim() || design.supportingText.trim() || design.photos.length,
  )

  useEffect(() => {
    if (!source?.design.photos.length) return
    const controller = new AbortController()
    void Promise.allSettled(
      source.design.photos.map(
        async ({ asset }) =>
          [asset, await decodePhoto(await loadPosterAsset(asset, controller.signal))] as const,
      ),
    ).then((results) => {
      if (controller.signal.aborted) return
      setImages((current) => {
        const next = new Map(current)
        for (const result of results) if (result.status === 'fulfilled') next.set(...result.value)
        return next
      })
      setLoading(false)
    })
    return () => controller.abort()
  }, [source, retry])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    if (!canvas.current) return
    try {
      renderPoster(canvas.current, design, images)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not draw the poster.')
    }
  }, [design, images])

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label)
    setError('')
    try {
      await action()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not complete this action.')
    } finally {
      setBusy('')
    }
  }

  function addPhotos(files: File[]) {
    if (files.length > MAX_PHOTOS - design.photos.length) {
      setError('A poster can contain up to four photos. Select fewer files or remove a photo.')
      return
    }
    void run('Processing photos…', async () => {
      const nextImages = new Map(images)
      const photos = [...design.photos]
      const failures = []
      for (const file of files) {
        try {
          const { blob, image } = await preparePhoto(file)
          const asset = await posterAssetKey(blob)
          if (photos.some((photo) => photo.asset === asset))
            throw new Error('This photo is already on the poster.')
          photos.push({ asset, name: file.name.slice(0, 160), zoom: 1, x: 0.5, y: 0.5 })
          nextImages.set(asset, image)
          localPhotos.current.set(asset, blob)
        } catch (error) {
          failures.push(
            file.name +
              ' — ' +
              (error instanceof Error ? error.message : 'Could not process this file.'),
          )
        }
      }
      setImages(nextImages)
      if (photos.length !== design.photos.length)
        setDesign({ ...design, photos, hero: design.hero ?? photos[0]?.asset })
      if (failures.length) setError(failures.join(' '))
    })
  }

  function changePhoto(index: number, patch: Partial<PosterPhoto>) {
    setDesign({
      ...design,
      photos: design.photos.map((photo, i) => (i === index ? { ...photo, ...patch } : photo)),
    })
  }

  function removePhoto(index: number) {
    const removed = design.photos[index].asset
    const photos = design.photos.filter((_, i) => i !== index)
    const hero = design.hero === removed ? photos[0]?.asset : design.hero
    const nextImages = new Map(images)
    nextImages.delete(removed)
    localPhotos.current.delete(removed)
    setImages(nextImages)
    setDesign({ ...design, photos, hero })
  }

  function movePhoto(index: number, offset: number) {
    const photos = [...design.photos]
    const [photo] = photos.splice(index, 1)
    photos.splice(index + offset, 0, photo)
    setDesign({ ...design, photos })
  }

  function requestClose() {
    if (busy) return
    if (dirty && !discard) setDiscard(true)
    else onClose()
  }

  async function postAttachment(blob: Blob) {
    let image = blob
    let extension = 'png'
    if (image.size > 400_000) {
      const bitmap = await createImageBitmap(blob)
      try {
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Could not prepare the poster for this post.')
        for (const scale of [1, 0.8]) {
          canvas.width = Math.round(bitmap.width * scale)
          canvas.height = Math.round(bitmap.height * scale)
          context.fillStyle = '#fff'
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
          for (const quality of [0.82, 0.72, 0.62, 0.52]) {
            const compressed = await new Promise<Blob>((resolve, reject) =>
              canvas.toBlob(
                (result) =>
                  result
                    ? resolve(result)
                    : reject(new Error('Could not prepare the poster for this post.')),
                'image/jpeg',
                quality,
              ),
            )
            if (compressed.size <= 400_000) {
              image = compressed
              extension = 'jpg'
              break
            }
          }
          if (image !== blob) break
        }
      } finally {
        bitmap.close()
      }
    }
    if (image.size > 400_000)
      throw new Error(
        'The poster is too large to attach. Download the PNG and add an image under 400 KB instead.',
      )
    const media = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Could not prepare the poster attachment.'))
      reader.readAsDataURL(image)
    })
    return { media, mediaName: `contentstudio-poster.${extension}` }
  }

  async function save() {
    try {
      if (source && design === source.design) {
        const attachment = attach
          ? await postAttachment(await loadPosterAsset(source.asset))
          : undefined
        await onSave(source, attach, attachment)
        return
      }
      const png = await exportPoster(design, images)
      for (const { asset } of design.photos) {
        const blob = localPhotos.current.get(asset)
        if (blob) {
          await storePosterAsset(blob, asset)
          localPhotos.current.delete(asset)
        }
      }
      const savedPoster = { design, asset: await storePosterAsset(png) }
      const attachment = attach ? await postAttachment(png) : undefined
      await onSave(savedPoster, attach, attachment)
    } catch (error) {
      if (attach) {
        const detail =
          error instanceof Error ? error.message : 'Please check your connection and retry.'
        throw new Error('Could not attach the poster to this post. ' + detail)
      }
      throw error
    }
  }

  const disabled = Boolean(busy) || loading
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) requestClose()
      }}
      title={poster ? 'Edit poster' : 'Create poster'}
      description="Add your own photos and try different styles for your 1080 × 1350 poster."
      className="poster-dialog"
    >
      <div className="poster-designer">
        <figure className="poster-canvas">
          <canvas ref={canvas} role="img" aria-label={design.headline.trim() || 'Poster preview'} />
          <figcaption className="muted">
            {templateLabels[design.template]} preview · 1080 × 1350 PNG
          </figcaption>
        </figure>
        <fieldset className="form-stack poster-controls" disabled={disabled || discard}>
          {!source &&
            !dirty &&
            (savedDrafts ? (
              savedDrafts.length ? (
                <Field label="Reuse a poster from a draft">
                  <select
                    value=""
                    onChange={(event) => {
                      const next = savedDrafts.find(({ id }) => id === event.target.value)?.poster
                      if (next) {
                        setLoading(Boolean(next.design.photos.length))
                        setDesign(next.design)
                        setSource(next)
                      }
                    }}
                  >
                    <option value="">Choose a saved poster</option>
                    {savedDrafts.map(({ id, idea, poster }) => (
                      <option key={id} value={id}>
                        {poster?.design.headline || idea || 'Untitled poster'}
                      </option>
                    ))}
                  </select>
                </Field>
              ) : (
                <p className="muted">No saved posters yet.</p>
              )
            ) : (
              <Button
                variant="outline"
                onClick={() =>
                  void run('Looking up saved posters…', async () => {
                    setSavedDrafts((await services.drafts.list()).filter((draft) => draft.poster))
                  })
                }
              >
                Use a saved poster
              </Button>
            ))}
          <Field
            label="Add photos"
            hint="JPEG, PNG, or WebP. Up to four photos and 12 MB per file."
          >
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              disabled={design.photos.length >= MAX_PHOTOS}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? [])
                event.target.value = ''
                if (files.length) addPhotos(files)
              }}
            />
          </Field>
          <PosterStylePicker
            design={design}
            images={images}
            onChange={(template) => setDesign({ ...design, template })}
          />
          <Field label="Headline">
            <textarea
              rows={2}
              maxLength={180}
              value={design.headline}
              onChange={(event) => setDesign({ ...design, headline: event.target.value })}
            />
          </Field>
          <Field label="Supporting text (optional)">
            <textarea
              rows={2}
              maxLength={180}
              value={design.supportingText}
              onChange={(event) => setDesign({ ...design, supportingText: event.target.value })}
            />
          </Field>
          <div className="poster-colors">
            {(
              [
                ['background', 'Background'],
                ['foreground', 'Text color'],
                ['accent', 'Accent'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={label}>
                <input
                  type="color"
                  value={design[key]}
                  onChange={(event) => setDesign({ ...design, [key]: event.target.value })}
                />
              </Field>
            ))}
          </div>
          {!!design.photos.length && (
            <fieldset className="poster-photo-list">
              <legend>Photos</legend>
              {design.photos.map((photo, index) => (
                <details key={photo.asset} className="poster-photo">
                  <summary>
                    {photo.name} {design.hero === photo.asset && <strong>· Hero</strong>}
                  </summary>
                  <div className="actions">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-pressed={design.hero === photo.asset}
                      onClick={() => setDesign({ ...design, hero: photo.asset })}
                    >
                      Use as hero
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={'Move ' + photo.name + ' up'}
                      disabled={index === 0}
                      onClick={() => movePhoto(index, -1)}
                    >
                      ↑
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={'Move ' + photo.name + ' down'}
                      disabled={index === design.photos.length - 1}
                      onClick={() => movePhoto(index, 1)}
                    >
                      ↓
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={'Remove ' + photo.name}
                      onClick={() => removePhoto(index)}
                    >
                      Remove
                    </Button>
                  </div>
                  {(
                    [
                      ['zoom', 'Zoom', 1, 4],
                      ['x', 'Horizontal crop', 0, 1],
                      ['y', 'Vertical crop', 0, 1],
                    ] as const
                  ).map(([key, label, min, max]) => (
                    <Field key={key} label={label}>
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={0.01}
                        value={photo[key]}
                        onChange={(event) =>
                          changePhoto(index, { [key]: event.target.valueAsNumber })
                        }
                      />
                    </Field>
                  ))}
                </details>
              ))}
            </fieldset>
          )}
          {canAttach && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={attach}
                onChange={(event) => setAttach(event.target.checked)}
              />
              {hasImage
                ? 'Replace the attached image with this poster'
                : 'Attach poster to this post'}
            </label>
          )}
          {message && <p className="muted">{message}</p>}
        </fieldset>
      </div>
      {loading && <p role="status">Loading saved photos…</p>}
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {missing && !loading && (
        <p role="alert">
          Some photos could not be loaded. Retry or remove the unavailable photos.{' '}
          <Button
            size="sm"
            variant="outline"
            disabled={disabled}
            onClick={() => {
              setLoading(true)
              setRetry(retry + 1)
            }}
          >
            Retry photos
          </Button>
        </p>
      )}
      {discard ? (
        <div className="poster-footer">
          <p role="alert">Discard unsaved changes to this poster?</p>
          <Button variant="outline" onClick={() => setDiscard(false)}>
            Keep editing
          </Button>
          <Button onClick={onClose}>Discard changes</Button>
        </div>
      ) : (
        <div className="poster-footer">
          <Button variant="outline" onClick={requestClose} disabled={Boolean(busy)}>
            Cancel
          </Button>
          <Button
            variant="outline"
            disabled={disabled || missing || !canOutput}
            onClick={() =>
              void run('Exporting PNG…', async () => {
                const blob = await exportPoster(design, images)
                const url = URL.createObjectURL(blob)
                const link = document.createElement('a')
                link.href = url
                link.download = 'contentstudio-poster.png'
                link.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
              })
            }
          >
            Download PNG
          </Button>
          <Button
            disabled={disabled || missing || !canOutput}
            onClick={() => void run('Saving poster to draft…', save)}
          >
            {attach ? 'Save and attach' : 'Save poster to draft'}
          </Button>
        </div>
      )}
    </Dialog>
  )
}
