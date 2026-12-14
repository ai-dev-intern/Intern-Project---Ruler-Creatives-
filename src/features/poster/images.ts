import { canvasBlob } from './render'

export async function decodePhoto(blob: Blob) {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => {
      throw new Error('This image could not be decoded. Choose another file.')
    })
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('This image has no pixels.')
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function preparePhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Choose a JPEG, PNG, or WebP photo.')
  if (!file.size || file.size > 12 * 1024 * 1024)
    throw new Error('Choose a photo between 1 byte and 12 MB.')
  const image = await decodePhoto(file)
  if (image.naturalWidth * image.naturalHeight > 32_000_000)
    throw new Error('Choose a photo under 32 megapixels.')
  const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Image processing is unavailable in this browser.')
  context.imageSmoothingQuality = 'high'
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await canvasBlob(canvas, 'image/webp')
  return { blob, image: await decodePhoto(blob) }
}
