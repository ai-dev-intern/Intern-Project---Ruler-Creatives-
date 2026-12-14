import { ImagePlus, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { Field, PlatformIcon, ReadableText } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { PosterImage } from '@/features/poster/PosterImage'
import { blogDestinations, communities, flairs, platformInfo } from '@/constants/platforms'
import { notify } from '@/stores/notifications'
import type { Account, Platform, Version } from '@/types/content'
import { characterCount, exportText, wordCount } from '@/utils/content'

export function VersionEditor({
  platform,
  version,
  onChange,
  limit,
  descriptionControls,
}: {
  platform: Platform
  version: Version
  onChange: (patch: Partial<Version>) => void
  limit: number
  descriptionControls?: ReactNode
}) {
  const line = (key: Exclude<keyof Version, 'posterAsset'>, label: string, placeholder?: string) => (
    <Field label={label}>
      <input
        value={version[key]}
        onChange={(event) => onChange({ [key]: event.target.value })}
        placeholder={placeholder}
      />
    </Field>
  )
  const body = (label: string) => (
    <Field label={label}>
      <textarea
        rows={8}
        value={version.body}
        onChange={(event) => onChange({ body: event.target.value })}
        placeholder="Write or generate a first draft…"
      />
    </Field>
  )
  const text = exportText(platform, version)
  const count = characterCount(text)
  return (
    <div className="form-stack">
      {platform === 'linkedin' && (
        <>
          {line('hook', 'Opening hook', 'Write an opening line')}
          {descriptionControls}
          {body('Main post')}
          {line('tags', 'Hashtags', '#BuildingInPublic')}
          {line('cta', 'Call to action', 'Invite readers to respond')}
        </>
      )}
      {platform === 'reddit' && (
        <>
          {line('title', 'Post title', 'Write a discussion title')}
          <Field label="Post type">
            <select
              value={version.postType}
              onChange={(event) =>
                onChange({ postType: event.target.value as Version['postType'] })
              }
            >
              <option value="text">Text post</option>
              <option value="link">Link post</option>
            </select>
          </Field>
          {version.postType === 'link' && line('link', 'Link URL', 'https://example.com')}
          {descriptionControls}
          {body(version.postType === 'link' ? 'Link description (optional)' : 'Markdown body')}
          <details className="rules">
            <summary>Example community rules</summary>
            <ul>
              <li>Describe the topic and why it matters to this community.</li>
              <li>Disclose your relationship to products you share.</li>
              <li>Avoid unsolicited promotion and duplicate posts.</li>
            </ul>
          </details>
        </>
      )}
      {platform === 'blog' && (
        <>
          {line('title', 'Article title', 'Title of your article')}
          {line('slug', 'URL slug', 'my-article-title')}
          <Field label="Introduction">
            <textarea
              rows={3}
              value={version.intro}
              onChange={(event) => onChange({ intro: event.target.value })}
            />
          </Field>
          {line('headings', 'Section headings', 'Context, Lessons, Next steps')}
          {body('Article body')}
          {line('seoTitle', 'SEO title')}
          {descriptionControls}
          {line('description', 'Meta description')}
          {line('tags', 'Tags', 'Writing, Product')}
          {line('category', 'Category', 'Product updates')}
        </>
      )}
      <div className="counter muted">
        <span>{wordCount(text)} words</span>
        <span className={platform === 'linkedin' && count > limit ? 'text-danger' : ''}>
          {count.toLocaleString()}
          {platform === 'linkedin' ? ' / ' + limit.toLocaleString() : ''} characters
        </span>
      </div>
      {platform !== 'reddit' && (
        <div className="attachment">
          <label className="button button-outline attachment-label">
            <ImagePlus size={16} />
            {platform === 'blog' ? 'Add featured image' : 'Attach image'}
            <input
              type="file"
              className="sr-only"
              aria-label={platform === 'blog' ? 'Add featured image' : 'Attach image'}
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) return
                if (
                  !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) ||
                  file.size > 400_000
                ) {
                  notify('Choose a PNG, JPEG, WebP, or GIF under 400 KB.', 'error')
                  return
                }
                const reader = new FileReader()
                reader.onload = () =>
                  onChange({ media: String(reader.result), mediaName: file.name, posterAsset: undefined })
                reader.onerror = () => notify('Could not read the attachment.', 'error')
                reader.readAsDataURL(file)
              }}
            />
          </label>
          {version.media && (
            <>
              <small>{version.mediaName}</small>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Remove image"
                onClick={() => onChange({ media: '', mediaName: '' })}
              >
                <X size={16} />
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
export function PlatformOptions({
  platform,
  version,
  accounts,
  onChange,
}: {
  platform: Platform
  version: Version
  accounts: Account[]
  onChange: (patch: Partial<Version>) => void
}) {
  const available = accounts.filter(
    (item) =>
      item.platform === platform && (platform !== 'blog' || item.detail === version.destination),
  )
  return (
    <div className="form-stack">
      {platform === 'blog' && (
        <Field label="Blog destination">
          <select
            value={version.destination}
            onChange={(event) => onChange({ destination: event.target.value, accountId: '' })}
          >
            {blogDestinations.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label={platformInfo[platform].label + ' account'}>
        <select
          value={version.accountId}
          onChange={(event) => onChange({ accountId: event.target.value })}
        >
          <option value="">Use connected default</option>
          {available.map((account) => (
            <option key={account.id} value={account.id}>
              {account.name}
              {account.connected ? '' : ' (disconnected)'}
            </option>
          ))}
        </select>
      </Field>
      {platform === 'reddit' && (
        <>
          <Field label="Subreddit">
            <select
              value={version.community}
              onChange={(event) => onChange({ community: event.target.value })}
            >
              {communities.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
          <Field label="Flair">
            <select
              value={version.flair}
              onChange={(event) => onChange({ flair: event.target.value })}
            >
              {flairs.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </select>
          </Field>
        </>
      )}
    </div>
  )
}
export function PlatformPreview({
  platform,
  version,
  name,
}: {
  platform: Platform
  version: Version
  name: string
}) {
  const content = exportText(platform, version)
  return (
    <div className={'post-preview preview-' + platform}>
      <div className="preview-author">
        <PlatformIcon platform={platform} />
        <div>
          <strong>
            {platform === 'reddit'
              ? version.community
              : platform === 'blog'
                ? version.destination
                : name}
          </strong>
          <small>
            {platform === 'reddit'
              ? version.flair
              : platform === 'blog'
                ? 'Article preview'
                : 'LinkedIn preview'}
          </small>
        </div>
      </div>
      {!content && <p className="muted">Your content will appear here as you write.</p>}
      {platform === 'blog' && version.posterAsset && <PosterImage asset={version.posterAsset} />}
      {platform === 'blog' && version.media && (
        <img src={version.media} alt={version.mediaName || 'Featured image'} />
      )}
      {platform !== 'linkedin' && version.title && <h3>{version.title}</h3>}
      {platform === 'linkedin' && version.hook && (
        <strong className="preview-hook">{version.hook}</strong>
      )}
      {platform === 'blog' && version.intro && <p>{version.intro}</p>}
      {platform === 'reddit' && version.postType === 'link' ? (
        <span className="preview-link">{version.link}</span>
      ) : (
        <ReadableText>{version.body}</ReadableText>
      )}
      {platform === 'linkedin' && (
        <>
          {version.cta && <p>{version.cta}</p>}
          {version.tags && <p className="preview-link">{version.tags}</p>}
          {version.media && <img src={version.media} alt={version.mediaName || 'Attached image'} />}
          {version.posterAsset && <PosterImage asset={version.posterAsset} />}
        </>
      )}
    </div>
  )
}
