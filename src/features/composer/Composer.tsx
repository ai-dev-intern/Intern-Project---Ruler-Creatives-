import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  PenLine,
  RotateCcw,
  Save,
  Send,
  Sparkles,
} from 'lucide-react'
import {
  Card,
  CardHead,
  Field,
  PageHeader,
  PlatformIcon,
  ResourceStatus,
} from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { config } from '@/app/config'
import { hasLivePublisher } from '../../../supabase/functions/_shared/live-publishers'
import { useAuth } from '@/app/AuthContext'
import { platformInfo } from '@/constants/platforms'
import {
  PlatformOptions,
  PlatformPreview,
  VersionEditor,
} from '@/features/platforms/PlatformEditor'
import { ReadinessPanel } from '@/features/readiness/ReadinessPanel'
import { PosterEntry } from '@/features/poster/PosterEntry'
import { PosterImage } from '@/features/poster/PosterImage'
import { posterCapability, posterDraftOnly } from '@/features/poster/capabilities'
import { useResource } from '@/hooks/useResource'
import { repository, services } from '@/services'
import { descriptionField } from '@/services/ai/description'
import { notify, notifyError } from '@/stores/notifications'
import { useDeveloper } from '@/stores/developer'
import { useWorkspace } from '@/stores/workspace'
import {
  createDraft,
  platforms,
  type Draft,
  type Platform,
  type Readiness,
  type Version,
} from '@/types/content'
import { exportText } from '@/utils/content'
import type { SavedPoster } from '@/types/poster'
import { GenerationSettings } from './GenerationSettings'
import { DescriptionControls } from './DescriptionControls'
import BusinessComposer from './BusinessComposer'

type GenerationChange = {
  before: Draft['versions']
  generated: Partial<Draft['versions']>
}

export default function Composer() {
  const { session } = useAuth()
  const [query] = useSearchParams()
  const draftId = query.get('draft')
  const taskId = query.get('task') ?? query.get('idea')
  if (draftId) return <ExistingDraft key={draftId} id={draftId} />
  if (session?.workspaceRole === 'business') {
    const targets = query.getAll('target')
    return (
      <BusinessComposer
        key={JSON.stringify([taskId, targets])}
        taskId={taskId}
        targets={targets}
      />
    )
  }
  return <NewDraft key={taskId ?? 'new'} taskId={taskId} />
}
function NewDraft({ taskId }: { taskId: string | null }) {
  const workspace = useWorkspace()
  const [initial] = useState(() => {
    const task = taskId ? repository.read().postTasks.find((item) => item.id === taskId) : undefined
    const draft = createDraft(
      task ? [task.text, task.notes].filter(Boolean).join('\n\n') : '',
      workspace.contentDefaults,
    )
    const preferred = platforms.filter((platform) => workspace.preferredPlatforms.includes(platform))
    draft.selected = preferred
    return draft
  })
  return <Editor initial={initial} />
}
function ExistingDraft({ id }: { id: string }) {
  const resource = useResource(services.drafts.list)
  const draft = resource.data?.find((item) => item.id === id)
  if (draft?.business) return <BusinessComposer initial={{ ...draft, business: draft.business }} />
  if (draft) return <Editor initial={draft} existing />
  if (resource.loading || resource.error) return <ResourceStatus {...resource} />
  return (
    <Card>
      <CardHead title="Draft not found" description="This draft may have been removed." />
      <Button asChild variant="outline">
        <Link to="/drafts">Back to drafts</Link>
      </Button>
    </Card>
  )
}
function Editor({ initial, existing = false }: { initial: Draft; existing?: boolean }) {
  const [draft, setDraft] = useState(initial)
  const [activeChoice, setActive] = useState<Platform>(initial.selected[0] ?? 'linkedin')
  const [previewIndex, setPreviewIndex] = useState(0)
  const [sync, setSync] = useState(existing ? 'Saved' : 'New draft')
  const [busy, setBusy] = useState('')
  const [pending, setPending] = useState<'publish' | 'schedule' | null>(null)
  const [approved, setApproved] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [schedulePlatform, setSchedulePlatform] = useState<Platform | null>(null)
  const [scheduledByPlatform, setScheduledByPlatform] = useState<Partial<Record<Platform, string>>>({})
  const [readiness, setReadiness] = useState<Partial<Record<Platform, Readiness>>>({})
  const [previous, setPrevious] = useState<GenerationChange[]>([])
  const revision = useRef(0)
  const saved = useRef(existing ? initial.updatedAt : '')
  const { current: autosave } = useRef<{ pending?: Draft; inFlight?: Promise<void> }>({})
  const accounts = useResource(services.platforms.list)
  const { name, linkedinLimit, descriptionStyle } = useWorkspace()
  const flags = useDeveloper((state) => state.flags)
  const navigate = useNavigate()
  const active = draft.selected.includes(activeChoice) ? activeChoice : draft.selected[0] ?? 'linkedin'
  const version = draft.versions[active]
  const capability = draft.selected.length ? posterCapability(active, version.destination) : undefined
  const scheduleTargets = draft.selected.filter((platform) => !posterDraftOnly(platform, draft.versions[platform]))
  const previewPlatform = draft.selected[previewIndex] ?? draft.selected[0] ?? active
  const submitting = busy === 'submit'
  const update = (patch: Partial<Draft>) =>
    setDraft((state) => ({
      ...state,
      ...patch,
      updatedAt: new Date(Math.max(Date.now(), Date.parse(state.updatedAt) + 1)).toISOString(),
    }))
  function changeVersion(platform: Platform, patch: Partial<Version>) {
    setDraft((state) => ({
      ...state,
      versions: { ...state.versions, [platform]: { ...state.versions[platform], ...patch } },
      updatedAt: new Date(Math.max(Date.now(), Date.parse(state.updatedAt) + 1)).toISOString(),
    }))
    setReadiness((state) => ({ ...state, [platform]: undefined }))
  }
  async function run(label: string, action: () => Promise<void>) {
    setBusy(label)
    try {
      await action()
    } catch (error) {
      if (label === 'submit')
        setSubmitError(error instanceof Error ? error.message : 'Something went wrong.')
      else notifyError(error)
    } finally {
      setBusy('')
    }
  }
  useEffect(() => {
    if (submitting) return
    if (draft === initial || draft.updatedAt === saved.current) return
    if (
      !draft.idea.trim() &&
      !draft.poster &&
      !platforms.some((platform) => exportText(platform, draft.versions[platform]).trim()) &&
      !saved.current
    )
      return
    autosave.pending = draft
    let current = true
    const timer = setTimeout(() => {
      setSync('Saving…')
      const service = saved.current ? services.content.update : services.drafts.save
      autosave.inFlight = Promise.resolve(autosave.inFlight)
        .then(() => (current && autosave.pending === draft ? service(draft) : undefined))
        .then(() => {
          if (current && autosave.pending === draft) {
            saved.current = draft.updatedAt
            autosave.pending = undefined
            setSync('Saved')
          }
        })
        .catch(() => {
          if (current) setSync('Autosave failed')
        })
    }, 950)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [autosave, draft, initial, submitting])
  useEffect(
    () => () => {
      const pending = autosave.pending
      if (pending) void services.drafts.save(pending).catch(notifyError)
    },
    [autosave],
  )
  function selectPlatform(platform: Platform) {
    if (draft.selected.includes(platform)) {
      const selected = draft.selected.filter((item) => item !== platform)
      if (active === platform) setActive(selected[0] ?? 'linkedin')
      update({ selected })
    } else {
      setActive(platform)
      update({ selected: [...draft.selected, platform] })
    }
  }
  async function generate(targets: Platform[]) {
    await run('generation', async () => {
      const generated = await services.ai.generate({
        idea: draft.idea,
        targets,
        draft,
        revision: revision.current,
      })
      revision.current++
      setPrevious((stack) => [...stack.slice(-9), { before: draft.versions, generated }])
      update({ versions: { ...draft.versions, ...generated } })
      setReadiness({})
      notify(
        'Generated ' +
          targets.length +
          (targets.length === 1 ? ' platform version.' : ' platform versions.'),
      )
    })
  }
  async function generateDescriptions() {
    await run('generation', async () => {
      const results = await Promise.all(draft.selected.map(async (platform) => {
        const result = await services.ai.generateDescription({ draft, platform, action: 'generate', style: descriptionStyle })
        return [platform, { [descriptionField(platform)]: result.description }] as const
      }))
      const generated = Object.fromEntries(results)
      const versions = { ...draft.versions }
      for (const platform of draft.selected) versions[platform] = { ...versions[platform], ...generated[platform] }
      setPrevious((stack) => [...stack.slice(-9), { before: draft.versions, generated }])
      update({ versions })
      notify('Descriptions generated for the selected platforms.')
    })
  }
  function undo() {
    const change = previous.at(-1)
    if (change) {
      const versions = { ...draft.versions }
      for (const platform of platforms) {
        const generated = change.generated[platform]
        if (!generated) continue
        const before = change.before[platform]
        const current = versions[platform]
        versions[platform] = {
          ...current,
          ...Object.fromEntries(
            (Object.keys(generated) as (keyof Version)[])
              .filter((key) => current[key] === generated[key])
              .map((key) => [key, before[key]]),
          ),
        }
      }
      update({ versions })
      setPrevious((stack) => stack.slice(0, -1))
      setReadiness({})
      notify('Restored the previous versions.')
    }
  }
  function markSaved() {
    saved.current = draft.updatedAt
    autosave.pending = undefined
    setSync('Saved')
  }
  async function persistDraft(selected = draft.selected) {
    await services.drafts.save({ ...draft, selected })
    markSaved()
  }
  function save() {
    void run('save', async () => {
      await autosave.inFlight
      await persistDraft()
      notify('Draft saved.')
    })
  }
  async function savePoster(
    poster: SavedPoster,
    attach: boolean,
    attachment?: { media: string; mediaName: string },
  ) {
    const pending = autosave.pending
    autosave.pending = undefined
    try {
      await autosave.inFlight
      const versions = { ...draft.versions }
      for (const platform of platforms) {
        const post = versions[platform]
        if (draft.selected.length && platform === active) {
          versions[platform] = {
            ...post,
            posterAsset: attach ? poster.asset : undefined,
            ...(attach && attachment
              ? attachment
              : post.posterAsset
                ? { media: '', mediaName: '' }
                : {}),
          }
        } else if (post.posterAsset) {
          versions[platform] = { ...post, posterAsset: poster.asset }
        }
      }
      const next = {
        ...draft,
        versions,
        poster,
        updatedAt: new Date(Math.max(Date.now(), Date.parse(draft.updatedAt) + 1)).toISOString(),
      }
      await services.drafts.save(next)
      saved.current = next.updatedAt
      setSync('Saved')
      setDraft(next)
      setReadiness({})
      notify(attach ? 'Poster attached and draft saved.' : 'Poster saved with the draft.')
    } catch (error) {
      autosave.pending = pending
      throw error
    }
  }
  function openApproval(action: 'publish' | 'schedule') {
    setSubmitError('')
    setApproved(false)
    if (action === 'schedule') {
      const nextHour = new Date(Date.now() + 60 * 60 * 1000)
      nextHour.setMinutes(0, 0, 0)
      const localValue = new Date(nextHour.getTime() - nextHour.getTimezoneOffset() * 60_000)
        .toISOString()
        .slice(0, 16)
      setScheduledByPlatform(
        Object.fromEntries(scheduleTargets.map((platform) => [platform, localValue])),
      )
      setSchedulePlatform(scheduleTargets[0] ?? null)
    }
    setPending(action)
  }
  function submit() {
    if (!pending || !approved || submitting) return
    setSubmitError('')
    void run('submit', async () => {
      await autosave.inFlight
      const draftDestinations =
        pending === 'publish'
          ? draft.selected.filter((platform) =>
              config.mock || !hasLivePublisher(platform) || posterDraftOnly(platform, draft.versions[platform]))
          : draft.selected.filter((platform) => !scheduleTargets.includes(platform))
      const selected = draft.selected.filter((platform) => !draftDestinations.includes(platform))
      const draftMessage =
        'Saved as draft. Connect an account with publishing permission to publish this post.'
      if (draftDestinations.length) {
        await persistDraft(draft.poster ? draft.selected : draftDestinations)
        notify(draft.poster ? 'Saved the draft and its poster.' : draftMessage)
        if (!selected.length) {
          setPending(null)
          void navigate('/drafts')
          return
        }
      }
      const input = {
        draft: { ...draft, selected },
        approved,
        linkedinLimit,
      }
      if (pending === 'schedule') {
        const missingTime = selected.find(
          (platform) => !scheduledByPlatform[platform] ||
            Date.parse(scheduledByPlatform[platform] ?? '') <= Date.now(),
        )
        if (missingTime) throw new Error('Choose a future post time for every selected platform.')
      }
      await services.publishing.approve(input)
      let results
      let savedAsDraft = false
      if (pending === 'publish') {
        const published = await services.publishing.publish(input)
        results = published.publications
        savedAsDraft = published.savedAsDraft
      } else {
        const scheduledPublications = []
        for (const platform of selected) {
          const publications = await services.scheduling.schedule({
            ...input,
            draft: { ...draft, selected: [platform] },
            scheduledFor: new Date(scheduledByPlatform[platform]!).toISOString(),
          })
          scheduledPublications.push(...publications)
        }
        results = scheduledPublications
      }
      if (savedAsDraft) {
        markSaved()
        if (!draftDestinations.length) notify(draftMessage)
      }
      const failures = results.filter((item) => item.status === 'Failed').length
      if (results.length)
        notify(
          failures
            ? results.length -
                failures +
                ' succeeded, ' +
                failures +
                ' failed. See publishing history.'
            : pending === 'publish'
              ? 'Publishing complete.'
              : 'Posts scheduled.',
          failures ? 'error' : 'success',
        )
      setPending(null)
      void navigate(savedAsDraft && !results.length ? '/drafts' : '/history')
    })
  }
  const hasContent =
    !!draft.idea.trim() ||
    !!draft.poster ||
    platforms.some((platform) => exportText(platform, draft.versions[platform]).trim())
  const posterEntry = (
    <PosterEntry key={'poster-' + (draft.selected.length ? active : 'no-platform')} poster={draft.poster}
      attached={Boolean(draft.selected.length && version.posterAsset)} disabled={Boolean(busy)}
      canAttach={capability?.attach} hasImage={Boolean(draft.selected.length && version.media)}
      message={capability?.message} onSave={savePoster} />
  )
  return (
    <div className="flow composer">
      <PageHeader
        title="Create Post"
        description="Write, adapt, and review one idea across your platforms."
      >
        <Button variant="outline" asChild>
          <Link to="/drafts">
            <ChevronLeft size={16} /> Drafts
          </Link>
        </Button>
        <Button variant="outline" disabled={!!busy || !hasContent} onClick={save}>
          <Save size={16} /> Save draft
        </Button>
      </PageHeader>
      <Card className="composer-start">
        <CardHead title="Start with your content" description="Paste your draft or idea here, choose platforms, then generate a version for each one." />
        <Field label="Paste your content or idea">
          <textarea rows={4} value={draft.idea} onChange={(event) => update({ idea: event.target.value })} placeholder="Paste text here, or write the key points you want to share." />
        </Field>
        <div className="actions editor-actions">
          <Button disabled={!draft.selected.length || !draft.idea.trim() || !!busy || !flags.intelligence} onClick={() => void generateDescriptions()}>
            <Sparkles size={16} /> Generate descriptions for selected platforms
          </Button>
          <Button variant="outline" disabled={!draft.selected.length || !draft.idea.trim() || !!busy || !flags.intelligence} onClick={() => void generate(draft.selected)}>
            Generate full platform posts
          </Button>
        </div>
      </Card>
      <div className="composer-grid">
        <Card className="composer-rail">
          <CardHead title="Platforms" description="Choose where this post will go." />
          <div className="platform-selection-actions" aria-label="Platform selection actions">
            <Button
              variant="ghost"
              size="sm"
              disabled={!!busy || draft.selected.length === platforms.length}
              onClick={() => update({ selected: [...platforms] })}
            >
              Select all
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!!busy || draft.selected.length === 0}
              onClick={() => update({ selected: [] })}
            >
              Clear
            </Button>
          </div>
          <fieldset disabled={!!busy} className="platform-selects">
            {platforms.map((platform) => (
              <label
                className={
                  'platform-option' + (draft.selected.includes(platform) ? ' selected' : '')
                }
                key={platform}
              >
                <PlatformIcon platform={platform} />
                <span>
                  <strong>{platformInfo[platform].label}</strong>
                  <small>{platformInfo[platform].description}</small>
                </span>
                <input
                  type="checkbox"
                  checked={draft.selected.includes(platform)}
                  onChange={() => selectPlatform(platform)}
                  aria-label={platformInfo[platform].label}
                />
              </label>
            ))}
          </fieldset>
          {!!draft.selected.length && (
            <fieldset disabled={!!busy} className="rail-options">
              <div className="rail-title">
                <h3>{platformInfo[active].label} settings</h3>
              </div>
              <ResourceStatus {...accounts} />
              <PlatformOptions
                platform={active}
                version={version}
                accounts={accounts.data ?? []}
                onChange={(patch) => changeVersion(active, patch)}
              />
            </fieldset>
          )}
        </Card>
        <Card className="composer-editor">
          <CardHead
            title="Content editor"
            description="Create a version for each selected platform, then review and customize each one."
          >
            <span className="sync-state" role="status">
              {sync === 'Saved' ? <Check size={14} /> : <FileText size={14} />}
              {sync}
            </span>
          </CardHead>
          <fieldset disabled={!!busy} className="form-stack">
            {flags.intelligence && (
              <details className="generation-details">
                <summary>
                  <Sparkles size={15} /> Generation preferences · {platformInfo[active].label}
                </summary>
                <GenerationSettings
                  value={draft.settings[active]}
                  onChange={(value) => {
                    update({ settings: { ...draft.settings, [active]: value } })
                    setReadiness((state) => ({ ...state, [active]: undefined }))
                  }}
                />
              </details>
            )}
            {flags.intelligence && (
              <div className="actions editor-actions">
                <Button
                  disabled={!draft.selected.length || !draft.idea.trim()}
                  onClick={() => void generate(draft.selected)}
                >
                  <Sparkles size={16} />
                  {busy === 'generation' ? 'Generating…' : 'Generate content'}
                </Button>
                {!!previous.length && (
                  <Button variant="outline" onClick={undo}>
                    <RotateCcw size={15} /> Undo generation
                  </Button>
                )}
              </div>
            )}
          </fieldset>
          {!draft.selected.length ? (
            <>
              <div className="editor-empty">
                <PenLine size={19} />
                <span>Select a platform to open its editor.</span>
              </div>
              {posterEntry}
            </>
          ) : (
            <>
              <div className="tabs" role="group" aria-label="Platform versions">
                {draft.selected.map((platform) => (
                  <button
                    className={active === platform ? 'active' : ''}
                    aria-pressed={active === platform}
                    key={platform}
                    onClick={() => setActive(platform)}
                    disabled={!!busy}
                  >
                    {platformInfo[platform].label}
                  </button>
                ))}
              </div>
              <fieldset disabled={!!busy}>
                <VersionEditor
                  key={active}
                  platform={active}
                  version={version}
                  onChange={(patch) => changeVersion(active, patch)}
                  limit={linkedinLimit}
                  descriptionControls={
                    flags.intelligence && (
                      <DescriptionControls
                        draft={draft}
                        platform={active}
                        apply={(description) =>
                          changeVersion(active, { [descriptionField(active)]: description })
                        }
                      />
                    )
                  }
                />
                {posterEntry}
                <div className="actions editor-actions">
                  {flags.intelligence && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!draft.idea.trim()}
                      onClick={() => void generate([active])}
                    >
                      <RotateCcw size={14} /> Regenerate {platformInfo[active].label}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!exportText(active, version)}
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(exportText(active, version))
                        .then(() => notify('Content copied.'))
                        .catch(notifyError)
                    }}
                  >
                    <Copy size={14} /> Copy
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!exportText(active, version)}
                    onClick={() => {
                      const url = URL.createObjectURL(
                        new Blob([exportText(active, version)], { type: 'text/markdown' }),
                      )
                      const link = document.createElement('a')
                      link.href = url
                      link.download = active + '-post.md'
                      link.click()
                      setTimeout(() => URL.revokeObjectURL(url), 1000)
                    }}
                  >
                    <Download size={14} /> Export
                  </Button>
                </div>
              </fieldset>
            </>
          )}
        </Card>
        <Card className="composer-rail">
          <CardHead
            title="Live preview"
            description={
              draft.selected.length
                ? platformInfo[active].label + ' version'
                : 'Select a platform to preview'
            }
          >
            <Eye size={18} className="muted" />
          </CardHead>
          {!!draft.selected.length && (
            <>
              <div className="preview-slider-controls">
                <Button variant="outline" size="icon" aria-label="Previous preview" disabled={draft.selected.length < 2} onClick={() => setPreviewIndex((index) => (index - 1 + draft.selected.length) % draft.selected.length)}><ChevronLeft size={16} /></Button>
                <span>{previewPlatform ? platformInfo[previewPlatform].label : ''} · {previewIndex + 1}/{draft.selected.length}</span>
                <Button variant="outline" size="icon" aria-label="Next preview" disabled={draft.selected.length < 2} onClick={() => setPreviewIndex((index) => (index + 1) % draft.selected.length)}><ChevronRight size={16} /></Button>
              </div>
              <PlatformPreview platform={previewPlatform} version={draft.versions[previewPlatform]} name={name} />
              {flags.readiness && (
                <ReadinessPanel
                  result={readiness[active]}
                  busy={!!busy}
                  onRun={() =>
                    void run('check', async () => {
                      const result = await services.readiness.evaluate(
                        active,
                        version,
                        linkedinLimit,
                        draft.settings[active].audience,
                      )
                      setReadiness((state) => ({ ...state, [active]: result }))
                    })
                  }
                />
              )}
            </>
          )}
          <div className="publish-actions">
            {flags.publishing && (
              <Button
                disabled={!!busy || !draft.selected.length}
                onClick={() => openApproval('publish')}
              >
                <Send size={16} /> Publish
              </Button>
            )}
            {flags.scheduling && (
              <Button
                variant="outline"
                disabled={!!busy || !scheduleTargets.length}
                onClick={() => openApproval('schedule')}
              >
                <CalendarClock size={16} /> Schedule post
              </Button>
            )}
          </div>
        </Card>
      </div>
      <Dialog
        open={!!pending}
        onOpenChange={(open) => {
          if (!open && busy !== 'submit') setPending(null)
        }}
        title={
          pending === 'schedule'
            ? 'Schedule this post'
            : 'Confirm publishing'
        }
        description="Review and approve the selected platform versions."
      >
        <form
          className="form-stack"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <div className="approval-platforms">
            {draft.selected.map((platform) => (
              <div key={platform}>
                <PlatformIcon platform={platform} small />
                {platformInfo[platform].label}
                {posterDraftOnly(platform, draft.versions[platform]) && ' · Draft only'}
              </div>
            ))}
          </div>
          {draft.selected.map((platform) => {
            const { posterAsset } = draft.versions[platform]
            return posterAsset && (
              <div className="poster-entry" key={platform}>
                <strong>{platformInfo[platform].label} poster</strong>
                <PosterImage asset={posterAsset} />
              </div>
            )
          })}
          {pending === 'schedule' && (
            <div className="schedule-slides">
              <div className="schedule-platform-tabs" role="tablist" aria-label="Platform schedule">
                {scheduleTargets.map((platform) => (
                  <button
                    type="button"
                    role="tab"
                    key={platform}
                    aria-selected={schedulePlatform === platform}
                    aria-controls={'schedule-panel-' + platform}
                    className={schedulePlatform === platform ? 'active' : ''}
                    onClick={() => setSchedulePlatform(platform)}
                  >
                    <PlatformIcon platform={platform} small />
                    {platformInfo[platform].label}
                  </button>
                ))}
              </div>
              {schedulePlatform && scheduleTargets.includes(schedulePlatform) && (
                <div
                  className="schedule-slide"
                  role="tabpanel"
                  id={'schedule-panel-' + schedulePlatform}
                >
                  <strong>{platformInfo[schedulePlatform].label} post</strong>
                  <p>{exportText(schedulePlatform, draft.versions[schedulePlatform]) || 'Add post content before scheduling.'}</p>
                  <Field
                    label="Publish date and time"
                    hint="Time is interpreted in your device’s local timezone."
                  >
                    <input
                      type="datetime-local"
                      required
                      value={scheduledByPlatform[schedulePlatform] ?? ''}
                      onChange={(event) =>
                        setScheduledByPlatform((times) => ({
                          ...times,
                          [schedulePlatform]: event.target.value,
                        }))
                      }
                    />
                  </Field>
                </div>
              )}
            </div>
          )}
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={approved}
              onChange={(event) => setApproved(event.target.checked)}
            />{' '}
            I reviewed and approve these versions.
          </label>
          {submitError && (
            <p role="alert" className="text-danger">
              {submitError}
            </p>
          )}
          <div className="dialog-actions">
            <Button
              type="button"
              variant="outline"
              disabled={busy === 'submit'}
              onClick={() => setPending(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!approved || busy === 'submit'}>
              {busy === 'submit'
                ? 'Submitting…'
                : pending === 'schedule'
                  ? 'Confirm schedule'
                  : 'Confirm publish'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  )
}
