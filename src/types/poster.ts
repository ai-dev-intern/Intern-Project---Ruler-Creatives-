export const posterTemplates = ['editorial', 'gallery', 'split', 'framed', 'mosaic'] as const
export type PosterTemplate = (typeof posterTemplates)[number]

export type PosterPhoto = {
  asset: string
  name: string
  zoom: number
  x: number
  y: number
}

export type PosterDesign = {
  template: PosterTemplate
  headline: string
  supportingText: string
  background: string
  foreground: string
  accent: string
  photos: PosterPhoto[]
  hero?: string
}

export type SavedPoster = { design: PosterDesign; asset: string }

export const emptyPoster: PosterDesign = {
  template: 'editorial',
  headline: '',
  supportingText: '',
  background: '#152b32',
  foreground: '#ffffff',
  accent: '#f6c968',
  photos: [],
}
