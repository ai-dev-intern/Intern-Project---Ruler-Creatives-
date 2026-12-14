import { config } from '@/app/config'
import type { BusinessPlatform, Platform, Version } from '@/types/content'

export function posterCapability(platform: Platform | BusinessPlatform, destination?: string) {
  switch (platform) {
    case 'blog':
      if (destination === 'WordPress')
        return {
          attach: true,
          message: config.mock
            ? 'The demo simulates scheduling. Hosted WordPress can publish the poster as a featured image.'
            : 'WordPress can publish this poster as the featured image. The connected account needs permission to upload media.',
        }
      return {
        attach: true,
        message:
          destination +
          ' posters can be saved to this draft and exported. Live publishing is available for WordPress.',
      }
    case 'linkedin':
      return {
        attach: true,
        message: 'LinkedIn posters can be saved, previewed, and exported. Scheduling is simulated.',
      }
    case 'facebook':
    case 'instagram':
      return {
        attach: true,
        message:
          'Save or export this attachment. This workspace saves planned post times for reference and has no live publisher for this platform.',
      }
    case 'reddit':
      return {
        attach: false,
        message:
          'ContentStudio supports Reddit text and link posts. Save the poster with the draft or export it separately.',
      }
    case 'youtube-shorts':
      return {
        attach: false,
        message:
          'YouTube Shorts requires video. Save the poster with the draft or export it separately.',
      }
  }
}

export function posterDraftOnly(platform: Platform, version: Version) {
  return platform === 'blog' && Boolean(version.posterAsset) && version.destination !== 'WordPress'
}
