import type { PosterTemplate } from '@/types/poster'

export const POSTER_WIDTH = 1080
export const POSTER_HEIGHT = 1350
export const MAX_PHOTOS = 4
export type Box = { x: number; y: number; width: number; height: number }

export const templateLabels: Record<PosterTemplate, string> = {
  editorial: 'Editorial',
  gallery: 'Gallery',
}

export function posterLayout(template: PosterTemplate, photoCount: number) {
  const count = Math.max(0, Math.min(MAX_PHOTOS, Math.floor(photoCount)))
  const hero: Box = { x: 60, y: 490, width: 960, height: count > 1 ? 590 : 800 }
  const photos: Box[] = count ? [hero] : []
  if (template === 'gallery') {
    hero.y = 60
    hero.height = count > 1 ? 645 : 820
  }

  const supportingY = template === 'gallery' ? 725 : 1100
  for (let index = 0; index < count - 1; index++) {
    const width = (960 - 20 * (count - 2)) / (count - 1)
    photos.push({ x: 60 + index * (width + 20), y: supportingY, width, height: 190 })
  }

  const textY = template === 'gallery' && count ? 960 : count ? 105 : 355
  return {
    marker: { x: 60, y: textY - 38, width: 88, height: 9 },
    headline: { x: 60, y: textY, width: 960, height: count ? 236 : 360 },
    supporting: { x: 60, y: textY + (count ? 250 : 385), width: 960, height: 90 },
    photos,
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
