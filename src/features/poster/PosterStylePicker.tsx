import { useEffect, useId, useRef } from 'react'
import { posterTemplates, type PosterDesign, type PosterTemplate } from '@/types/poster'
import { templateLabels } from './layout'
import { renderPoster } from './render'

function StylePreview({
  template,
  design,
  images,
}: {
  template: PosterTemplate
  design: PosterDesign
  images: ReadonlyMap<string, HTMLImageElement>
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!canvas.current?.getContext('2d')) return
    renderPoster(
      canvas.current,
      {
        ...design,
        template,
        headline: design.headline.trim() || 'Your headline',
      },
      images,
      { width: 160, showPhotoSlots: true },
    )
  }, [template, design, images])

  return <canvas ref={canvas} width={160} height={200} aria-hidden="true" />
}

export function PosterStylePicker({
  design,
  images,
  onChange,
}: {
  design: PosterDesign
  images: ReadonlyMap<string, HTMLImageElement>
  onChange: (template: PosterTemplate) => void
}) {
  const name = useId()

  return (
    <fieldset className="poster-style-picker">
      <legend>Poster style</legend>
      <div className="poster-style-options">
        {posterTemplates.map((template) => (
          <label className="poster-style-option" key={template}>
            <input
              className="sr-only"
              type="radio"
              name={name}
              checked={template === design.template}
              onChange={() => onChange(template)}
            />
            <StylePreview template={template} design={design} images={images} />
            <span>{templateLabels[template]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
