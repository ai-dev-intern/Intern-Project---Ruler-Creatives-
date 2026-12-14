import type { PosterTemplate } from '@/types/poster'

export const POSTER_WIDTH = 1080
export const POSTER_HEIGHT = 1350
export const MAX_PHOTOS = 4
export type Box = { x: number; y: number; width: number; height: number }

type PosterLayout = {
  marker: Box
  headline: Box
  supporting: Box
  photos: Box[]
  alignment?: 'center'
  frame?: Box
}

export const templateLabels: Record<PosterTemplate, string> = {
  editorial: 'Editorial',
  gallery: 'Gallery',
  split: 'Split',
  framed: 'Framed',
  mosaic: 'Mosaic',
}

function photoStrip(count: number, area: Box, axis: 'row' | 'column') {
  const gap = 20
  return Array.from({ length: count }, (_, index): Box => {
    if (axis === 'row') {
      const width = (area.width - gap * (count - 1)) / count
      return { ...area, x: area.x + index * (width + gap), width }
    }
    const height = (area.height - gap * (count - 1)) / count
    return { ...area, y: area.y + index * (height + gap), height }
  })
}

export function posterLayout(template: PosterTemplate, photoCount: number): PosterLayout {
  const count = Math.max(0, Math.min(MAX_PHOTOS, Math.floor(photoCount)))
  const supports = Math.max(0, count - 1)

  if (template === 'split') {
    return {
      marker: { x: 64, y: 334, width: 12, height: 90 },
      headline: { x: 64, y: 466, width: count ? 410 : 952, height: 330 },
      supporting: { x: 64, y: 822, width: count ? 410 : 952, height: 165 },
      photos: count
        ? [
            { x: 520, y: 64, width: 496, height: supports ? 985 : 1222 },
            ...photoStrip(supports, { x: 64, y: 1080, width: 952, height: 206 }, 'row'),
          ]
        : [],
    }
  }

  if (template === 'framed') {
    const heroHeight = supports ? 590 : 750
    const textY = count ? 972 : 434
    return {
      marker: { x: 510, y: textY - 36, width: 60, height: 6 },
      headline: { x: 96, y: textY, width: 888, height: 210 },
      supporting: { x: 96, y: textY + 224, width: 888, height: 92 },
      photos: count
        ? [
            { x: 118, y: 120, width: 844, height: heroHeight },
            ...photoStrip(supports, { x: 118, y: 754, width: 844, height: 151 }, 'row'),
          ]
        : [],
      alignment: 'center',
      frame: count ? { x: 98, y: 100, width: 884, height: heroHeight + 40 } : undefined,
    }
  }

  if (template === 'mosaic') {
    const textY = count ? 900 : 380
    return {
      marker: { x: 60, y: textY - 42, width: 155, height: 12 },
      headline: { x: 60, y: textY, width: 960, height: 230 },
      supporting: { x: 60, y: textY + 248, width: 960, height: 122 },
      photos: count
        ? [
            { x: 60, y: 60, width: supports ? 612 : 960, height: 760 },
            ...photoStrip(supports, { x: 692, y: 60, width: 328, height: 760 }, 'column'),
          ]
        : [],
    }
  }

  const hero: Box = { x: 60, y: 490, width: 960, height: count > 1 ? 590 : 800 }
  if (template === 'gallery') {
    hero.y = 60
    hero.height = count > 1 ? 645 : 820
  }

  const supportingY = template === 'gallery' ? 725 : 1100
  const textY = template === 'gallery' && count ? 960 : count ? 105 : 355
  return {
    marker: { x: 60, y: textY - 38, width: 88, height: 9 },
    headline: { x: 60, y: textY, width: 960, height: count ? 236 : 360 },
    supporting: { x: 60, y: textY + (count ? 250 : 385), width: 960, height: 90 },
    photos: count
      ? [hero, ...photoStrip(supports, { x: 60, y: supportingY, width: 960, height: 190 }, 'row')]
      : [],
  }
}

export function coverCrop(
  width: number,
  height: number,
  box: Box,
  zoom: number,
  x: number,
  y: number,
): Box {
  const scale = Math.max(box.width / width, box.height / height) * Math.max(1, zoom)
  const cropWidth = Math.min(width, box.width / scale)
  const cropHeight = Math.min(height, box.height / scale)
  return {
    x: (width - cropWidth) * Math.max(0, Math.min(1, x)),
    y: (height - cropHeight) * Math.max(0, Math.min(1, y)),
    width: cropWidth,
    height: cropHeight,
  }
}
