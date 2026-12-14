import type { PosterDesign } from '@/types/poster'
import { coverCrop, posterLayout, POSTER_HEIGHT, POSTER_WIDTH, type Box } from './layout'

function wrap(text: string, width: number, measure: (text: string) => number) {
  const lines: string[] = []
  for (const paragraph of text.split(/\r?\n/u)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/u)) {
      const next = line ? line + ' ' + word : word
      if (measure(next) <= width) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const character of word) {
        if (line && measure(line + character) > width) {
          lines.push(line)
          line = ''
        }
        line += character
      }
    }
    lines.push(line)
  }
  return lines
}

export function fitPosterText(
  text: string,
  box: Box,
  maxSize: number,
  measure: (text: string, size: number) => number,
) {
  const minSize = 18
  for (let size = maxSize; size >= minSize; size -= 2) {
    const lineHeight = Math.ceil(size * 1.16)
    const lines = wrap(text, box.width, (line) => measure(line, size))
    const capacity = Math.floor(box.height / lineHeight)
    if (lines.length <= capacity) return { lines, size, lineHeight }
    if (size === minSize && capacity > 0) {
      const visible = lines.slice(0, capacity)
      const last = Array.from(visible[capacity - 1])
      while (last.length && measure(last.join('') + '…', size) > box.width) last.pop()
      visible[capacity - 1] = last.join('').trimEnd() + '…'
      return { lines: visible, size, lineHeight }
    }
  }
  return { lines: [], size: minSize, lineHeight: 0 }
}

export function renderPoster(
  canvas: HTMLCanvasElement,
  design: PosterDesign,
  images: ReadonlyMap<string, HTMLImageElement>,
  { width = POSTER_WIDTH, showPhotoSlots = false } = {},
) {
  const scale = width / POSTER_WIDTH
  canvas.width = width
  canvas.height = Math.round(POSTER_HEIGHT * scale)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas drawing is unavailable in this browser.')
  context.scale(scale, scale)

  const photos = [...design.photos]
  const hero = photos.findIndex(({ asset }) => asset === design.hero)
  if (hero > 0) photos.unshift(...photos.splice(hero, 1))
  const layout = posterLayout(design.template, photos.length || (showPhotoSlots ? 3 : 0))
  const fill = (box: Box, color: string) => {
    context.fillStyle = color
    context.fillRect(box.x, box.y, box.width, box.height)
  }
  fill({ x: 0, y: 0, width: POSTER_WIDTH, height: POSTER_HEIGHT }, design.background)
  fill(layout.marker, design.accent)
  if (layout.frame) {
    const { x, y, width, height } = layout.frame
    context.strokeStyle = design.accent
    context.lineWidth = 4
    context.strokeRect(x, y, width, height)
  }
  context.imageSmoothingQuality = 'high'
  layout.photos.forEach((box, index) => {
    const photo = photos[index]
    const image = photo && images.get(photo.asset)
    if (!image) {
      if (showPhotoSlots) {
        context.save()
        context.globalAlpha = index === 0 ? 0.36 : 0.22
        fill(box, design.accent)
        context.restore()
      }
      return
    }
    const crop = coverCrop(
      image.naturalWidth,
      image.naturalHeight,
      box,
      photo.zoom,
      photo.x,
      photo.y,
    )
    context.drawImage(
      image,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      box.x,
      box.y,
      box.width,
      box.height,
    )
  })

  const write = (text: string, box: Box, maxSize: number, weight: number) => {
    const font = (size: number) => weight + ' ' + size + 'px system-ui, sans-serif'
    const fitted = fitPosterText(text.trim(), box, maxSize, (line, size) => {
      context.font = font(size)
      return context.measureText(line).width
    })
    context.font = font(fitted.size)
    context.textBaseline = 'top'
    context.fillStyle = design.foreground
    context.save()
    context.beginPath()
    context.rect(box.x, box.y, box.width, box.height)
    context.clip()
    const x = layout.alignment === 'center' ? box.x + box.width / 2 : box.x
    if (layout.alignment) context.textAlign = layout.alignment
    fitted.lines.forEach((line, index) =>
      context.fillText(line, x, box.y + index * fitted.lineHeight),
    )
    context.restore()
  }
  write(design.headline, layout.headline, 112, 800)
  write(design.supportingText, layout.supporting, 38, 400)
}

export function canvasBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/webp') {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob)
        else reject(new Error('Could not create the image.'))
      },
      type,
      0.9,
    )
  })
}

export function exportPoster(design: PosterDesign, images: ReadonlyMap<string, HTMLImageElement>) {
  if (design.photos.some(({ asset }) => !images.has(asset)))
    throw new Error('Load all poster photos before exporting.')
  const canvas = document.createElement('canvas')
  renderPoster(canvas, design, images)
  return canvasBlob(canvas, 'image/png')
}
