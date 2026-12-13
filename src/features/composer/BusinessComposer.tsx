import { useState } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, Plug, Save } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHead, Field, PageHeader, ResourceStatus } from '@/components/shared/ui'
import { businessChannels } from '@/constants/businessChannels'
import { useResource } from '@/hooks/useResource'
import { repository, services } from '@/services'
import { notify, notifyError } from '@/stores/notifications'
import { createDraft, type BusinessPlatform, type BusinessPost, type Draft } from '@/types/content'
import type { Settings } from '@/types/content'
import { useWorkspace } from '@/stores/workspace'

type BusinessPostDraft = Draft & { business: NonNullable<Draft['business']> }

function createBusinessDraft(
  targets: string[],
  taskId: string | null | undefined,
  defaults: Settings,
  preferred: string[],
): BusinessPostDraft {
  const task = taskId ? repository.read().postTasks.find((item) => item.id === taskId) : undefined
  const selected = targets.length
    ? targets
    : preferred.some((id) => businessChannels.some((channel) => channel.id === id))
      ? preferred
      : businessChannels.map(({ id }) => id)
  return {
    ...createDraft(task ? [task.text, task.notes].filter(Boolean).join('\n\n') : '', defaults),
    business: {
      selected: businessChannels.map(({ id }) => id).filter((id) => selected.includes(id)),
      posts: {},
    },
  }
}

export default function BusinessComposer({
  draftId,
  taskId,
  targets,
}: {
  draftId: string | null
  taskId: string | null
  targets: string[]
}) {
  if (draftId) return <SavedBusinessDraft id={draftId} />
  return <BusinessEditor targets={targets} taskId={taskId} />
}

function SavedBusinessDraft({ id }: { id: string }) {
  const resource = useResource(services.drafts.list)
  if (resource.loading || resource.error) return <ResourceStatus {...resource} />
  const draft = resource.data?.find((item) => item.id === id)
  if (draft?.business) return <BusinessEditor initial={{ ...draft, business: draft.business }} />
  return (
    <Card>
      <CardHead
        title="Business draft not found"
        description="Choose a business draft from the Drafts page."
      />
      <Button variant="outline" asChild>
        <Link to="/drafts">Back to drafts</Link>
      </Button>
    </Card>
  )
}

const emptyPost: BusinessPost = { title: '', body: '' }

function BusinessEditor({
  initial,
  taskId,
  targets = [],
}: {
  initial?: BusinessPostDraft
  taskId?: string | null
  targets?: string[]
}) {
  const workspace = useWorkspace()
  const [draft, setDraft] = useState(() => initial ?? createBusinessDraft(
    targets,
    taskId,
    workspace.contentDefaults,
    workspace.preferredPlatforms,
  ))
  const [active, setActive] = useState<BusinessPlatform | undefined>(draft.business.selected[0])
  const [busy, setBusy] = useState(false)
  const { selected, posts } = draft.business
  const channel = businessChannels.find(({ id }) => id === active)
  const post = active ? (posts[active] ?? emptyPost) : emptyPost
  const hasContent = Boolean(
    draft.idea.trim() ||
    Object.values(posts).some(({ title, body }) => title.trim() || body.trim()),
  )

  function togglePlatform(id: BusinessPlatform) {
    const next = selected.includes(id)
      ? selected.filter((platform) => platform !== id)
      : [...selected, id]
    setDraft({ ...draft, business: { ...draft.business, selected: next } })
    setActive(next.includes(id) ? id : active === id ? next[0] : active)
  }

  function updatePost(id: BusinessPlatform, patch: Partial<BusinessPost>) {
    setDraft((current) => ({
      ...current,
      business: {
        ...current.business,
        posts: {
          ...current.business.posts,
          [id]: { ...(current.business.posts[id] ?? emptyPost), ...patch },
        },
      },
    }))
  }

  async function save() {
    setBusy(true)
    const next = { ...draft, updatedAt: new Date().toISOString() }
    try {
      await services.drafts.save(next)
      setDraft(next)
      notify('Draft saved.')
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flow composer">
      <PageHeader
        title="Create Post"
        description="Draft content for Facebook, Instagram, and YouTube Shorts."
      >
        <Button variant="outline" asChild>
          <Link to="/drafts">
            <ChevronLeft size={16} /> Drafts
          </Link>
        </Button>
        <Button onClick={() => void save()} disabled={busy || !hasContent}>
          <Save size={16} /> {busy ? 'Saving...' : 'Save draft'}
        </Button>
      </PageHeader>
      <div className="composer-grid">
        <Card className="composer-rail">
          <CardHead title="Platforms" description="Choose where you plan to share the post." />
          <div className="platform-selection-actions" aria-label="Platform selection actions">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || selected.length === businessChannels.length}
              onClick={() => {
                const all = businessChannels.map(({ id }) => id)
                setDraft({ ...draft, business: { ...draft.business, selected: all } })
                setActive(all[0])
              }}
            >
              Select all
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy || selected.length === 0}
              onClick={() => {
                setDraft({ ...draft, business: { ...draft.business, selected: [] } })
                setActive(undefined)
              }}
            >
              Clear
            </Button>
          </div>
          <fieldset disabled={busy} className="platform-selects">
            {businessChannels.map(({ id, name, description, icon: Icon, tone }) => (
              <label
                key={id}
                className={'platform-option' + (selected.includes(id) ? ' selected' : '')}
              >
                <span className={'icon-tile ' + tone} aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span>
                  <strong>{name}</strong>
                  <small>{description}</small>
                </span>
                <input
                  type="checkbox"
                  aria-label={name}
                  checked={selected.includes(id)}
                  onChange={() => togglePlatform(id)}
                />
              </label>
            ))}
          </fieldset>
          <p className="muted">Live publishing needs a configured platform connection.</p>
          <Button variant="outline" asChild>
            <Link to="/integrations">
              <Plug size={16} /> Connected Platforms
            </Link>
          </Button>
        </Card>
        <Card className="form-stack">
          <CardHead title="Post content" />
          <Field label="Your idea">
            <textarea
              value={draft.idea}
              rows={3}
              disabled={busy}
              onChange={(event) => setDraft({ ...draft, idea: event.target.value })}
            />
          </Field>
          {selected.length > 0 && (
            <div
              className="schedule-platform-tabs business-platform-tabs"
              role="tablist"
              aria-label="Business platform drafts"
            >
              {businessChannels
                .filter(({ id }) => selected.includes(id))
                .map(({ id, name }) => (
                  <Button
                    key={id}
                    size="sm"
                    variant={active === id ? 'default' : 'outline'}
                    role="tab"
                    aria-selected={active === id}
                    onClick={() => setActive(id)}
                  >
                    {name}
                  </Button>
                ))}
            </div>
          )}
          {channel && (
            <fieldset className="form-stack" disabled={busy}>
              <legend>{channel.name} version</legend>
              {channel.id === 'youtube-shorts' && (
                <Field label="Video title">
                  <input
                    value={post.title}
                    onChange={(event) => updatePost(channel.id, { title: event.target.value })}
                  />
                </Field>
              )}
              <Field label={channel.bodyLabel}>
                <textarea
                  value={post.body}
                  rows={6}
                  onChange={(event) => updatePost(channel.id, { body: event.target.value })}
                />
              </Field>
              <Field
                label="Planned post time"
                hint="Saved with this platform draft in your device’s local timezone."
              >
                <input
                  type="datetime-local"
                  value={post.scheduledFor ?? ''}
                  onChange={(event) => updatePost(channel.id, { scheduledFor: event.target.value })}
                />
              </Field>
            </fieldset>
          )}
        </Card>
      </div>
    </div>
  )
}
