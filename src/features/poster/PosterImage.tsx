import { useEffect, useState } from 'react'
import { loadPosterAsset } from '@/services/media/posterAssets'

export function PosterImage({ asset, alt = 'Attached poster' }: { asset: string; alt?: string }) {
  const [result, setResult] = useState<{ asset: string; url?: string }>()

  useEffect(() => {
    const request = new AbortController()
    let url: string | undefined
    void loadPosterAsset(asset, request.signal)
      .then((blob) => {
        if (!request.signal.aborted) {
          url = URL.createObjectURL(blob)
          setResult({ asset, url })
        }
      })
      .catch(() => {
        if (!request.signal.aborted) setResult({ asset })
      })
    return () => {
      request.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [asset])

  if (result?.asset !== asset) return <small role="status">Loading poster…</small>
  if (!result.url) return <small role="alert">The attached poster could not be loaded.</small>
  return <img className="poster-thumbnail" src={result.url} alt={alt} />
}
