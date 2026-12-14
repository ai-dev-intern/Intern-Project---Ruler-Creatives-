export const posterBucket = 'poster-assets'
export const posterPngKey = /^[0-9a-f]{64}\.png$/
export const posterImageKey = /^[0-9a-f]{64}\.(png|webp)$/

export async function isPosterPng(blob: Blob) {
  if (blob.size <= 33 || blob.size > 8 * 1024 * 1024) return false
  const header = new DataView(await blob.slice(0, 24).arrayBuffer())
  return (
    header.getUint32(0) === 0x89504e47 &&
    header.getUint32(4) === 0x0d0a1a0a &&
    header.getUint32(8) === 13 &&
    header.getUint32(12) === 0x49484452 &&
    header.getUint32(16) === 1080 &&
    header.getUint32(20) === 1350
  )
}
