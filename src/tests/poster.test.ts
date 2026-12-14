import { describe, expect, it } from 'vitest'
import {
  coverCrop,
  MAX_PHOTOS,
  posterLayout,
  POSTER_HEIGHT,
  POSTER_WIDTH,
  type Box,
} from '@/features/poster/layout'
import { fitPosterText } from '@/features/poster/render'
import { posterTemplates } from '@/types/poster'
import { isPosterPng } from '../../supabase/functions/_shared/poster-format'

function overlaps(a: Box, b: Box) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
}

describe('poster layouts', () => {
  it.each(posterTemplates)('%s keeps every supported arrangement in bounds', (template) => {
    for (let count = 0; count <= MAX_PHOTOS; count++) {
      const { marker, headline, supporting, photos, frame } = posterLayout(template, count)
      expect(photos).toHaveLength(count)
      const boxes = [marker, headline, supporting, ...photos]
      boxes.forEach((box, index) => {
        expect(box.x).toBeGreaterThanOrEqual(0)
        expect(box.y).toBeGreaterThanOrEqual(0)
        expect(box.width).toBeGreaterThan(0)
        expect(box.height).toBeGreaterThan(0)
        expect(box.x + box.width).toBeLessThanOrEqual(POSTER_WIDTH)
        expect(box.y + box.height).toBeLessThanOrEqual(POSTER_HEIGHT)
        expect(boxes.slice(index + 1).some((other) => overlaps(box, other))).toBe(false)
      })
      if (frame) {
        const [hero, ...supportingPhotos] = photos
        expect(frame.x).toBeLessThan(hero.x)
        expect(frame.y).toBeLessThan(hero.y)
        expect(frame.x + frame.width).toBeGreaterThan(hero.x + hero.width)
        expect(frame.y + frame.height).toBeGreaterThan(hero.y + hero.height)
        expect(
          [marker, headline, supporting, ...supportingPhotos].some((box) => overlaps(frame, box)),
        ).toBe(false)
      }
    }
  })
})

describe('poster crop', () => {
  it.each([
    [2000, 400],
    [400, 2000],
    [1080, 1350],
  ])('covers a tall frame with a %i × %i source', (width, height) => {
    const box = { x: 0, y: 0, width: 300, height: 640 }
    const centered = coverCrop(width, height, box, 1, 0.5, 0.5)
    const start = coverCrop(width, height, box, 3, -1, -1)
    const end = coverCrop(width, height, box, 3, 2, 2)
    expect(centered.x + centered.width / 2).toBeCloseTo(width / 2)
    expect(centered.y + centered.height / 2).toBeCloseTo(height / 2)
    expect(centered.width / centered.height).toBeCloseTo(box.width / box.height)
    expect(start.width / start.height).toBeCloseTo(box.width / box.height)
    expect(start.width).toBeCloseTo(centered.width / 3)
    expect([start.x, start.y]).toEqual([0, 0])
    expect(end.x + end.width).toBeCloseTo(width)
    expect(end.y + end.height).toBeCloseTo(height)
  })
})

describe('poster text', () => {
  const measure = (text: string, size: number) => (Array.from(text).length * size) / 2
  const box = { x: 0, y: 0, width: 320, height: 145 }

  it('fits a multiline headline and a long unbroken word', () => {
    const text = 'A clear headline\n' + '界'.repeat(35)
    const result = fitPosterText(text, box, 112, measure)
    expect(result.size).toBeLessThan(112)
    expect(result.lines.join('').replaceAll(' ', '')).toBe(text.replace(/\s/g, ''))
    expect(result.lines.length * result.lineHeight).toBeLessThanOrEqual(box.height)
    result.lines.forEach((line) =>
      expect(measure(line, result.size)).toBeLessThanOrEqual(box.width),
    )
  })

  it('keeps overflow bounded and marks truncation', () => {
    const narrow = { ...box, width: 90, height: 46 }
    const { lines, size, lineHeight } = fitPosterText(
      'A long paragraph '.repeat(16),
      narrow,
      38,
      measure,
    )
    expect(lines.at(-1)).toMatch(/…$/)
    expect(lines.length * lineHeight).toBeLessThanOrEqual(narrow.height)
    lines.forEach((line) => expect(measure(line, size)).toBeLessThanOrEqual(narrow.width))
  })
})

it('requires a PNG signature and the fixed export dimensions at the publisher', async () => {
  const header = new Uint8Array(40)
  const bytes = new DataView(header.buffer)
  ;[0x89504e47, 0x0d0a1a0a, 13, 0x49484452, POSTER_WIDTH, POSTER_HEIGHT].forEach((value, index) =>
    bytes.setUint32(index * 4, value),
  )
  expect(await isPosterPng(new Blob([header]))).toBe(true)
  bytes.setUint32(16, 1350)
  expect(await isPosterPng(new Blob([header]))).toBe(false)
  expect(await isPosterPng(new Blob(['not a png'], { type: 'image/png' }))).toBe(false)
})
