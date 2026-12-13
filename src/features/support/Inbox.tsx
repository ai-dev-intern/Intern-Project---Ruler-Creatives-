import { useMemo, useState } from 'react'
import { Eye, EyeOff, Flag, Inbox as InboxIcon, MessageSquareText, RefreshCw, Star } from 'lucide-react'
import { PageHeader, ResourceStatus } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import type { SupportSubmission } from '@/services/api/contracts'

const dateTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))

function Submission({ item, busy, onTogglePublish }: { item: SupportSubmission; busy: boolean; onTogglePublish: (item: SupportSubmission) => void }) {
  const complaint = item.kind === 'complaint'
  return (
    <article className={`submission-item ${complaint ? 'submission-complaint' : 'submission-feedback'}`}>
      <div className="submission-mark" aria-hidden="true">
        {complaint ? <Flag size={19} /> : <MessageSquareText size={19} />}
      </div>
      <div className="submission-content">
        <div className="submission-heading">
          <div>
            <span className="submission-kind">{complaint ? 'Complaint' : 'Feedback'}{item.issue && ` · ${item.issue}`}</span>
            {item.rating && (
              <span className="submission-rating" aria-label={`${item.rating} out of 5 stars`}>
                {Array.from({ length: item.rating }, (_, index) => <Star size={13} fill="currentColor" key={index} />)}
                <span>{item.rating}/5</span>
              </span>
            )}
          </div>
          <time dateTime={item.createdAt}>{dateTime(item.createdAt)}</time>
        </div>
        <p>{item.description}</p>
        {(item.contactName || item.contactEmail) && (
          <div className="submission-contact">
            {item.contactName && <span>{item.contactName}</span>}
            {item.contactEmail && <a href={`mailto:${item.contactEmail}`}>{item.contactEmail}</a>}
          </div>
        )}
        <small>Reference {item.id.slice(0, 8)}</small>
        {!complaint && (
          <div className="submission-publish-row">
            {item.dashboardConsent ? (
              <>
                <span className={item.publishedAt ? 'submission-public-status is-public' : 'submission-public-status'}>
                  {item.publishedAt ? 'Shown on dashboard' : 'Not shown on dashboard'}
                </span>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => onTogglePublish(item)}>
                  {item.publishedAt ? <><EyeOff size={14} /> Remove from dashboard</> : <><Eye size={14} /> Publish to dashboard</>}
                </Button>
              </>
            ) : <span className="submission-public-status">Private · dashboard sharing was not approved</span>}
          </div>
        )}
      </div>
    </article>
  )
}

export default function Inbox() {
  const resource = useResource(services.submissions.inbox)
  const [filter, setFilter] = useState<'All' | 'Feedback' | 'Complaints'>('All')
  const [busyId, setBusyId] = useState('')
  const [actionError, setActionError] = useState('')
  const entries = useMemo(
    () => resource.data?.submissions ?? [],[resource.data?.submissions],
  )
  const rows = useMemo(
    () => entries.filter((item) => filter === 'All' || (filter === 'Feedback' ? item.kind === 'feedback' : item.kind === 'complaint')),
    [entries, filter],
  )
  const feedbackCount = entries.filter((item) => item.kind === 'feedback').length
  const complaintCount = entries.length - feedbackCount

  async function togglePublish(item: SupportSubmission) {
    setBusyId(item.id)
    setActionError('')
    try {
      if (item.publishedAt) await services.submissions.unpublishFeedback(item.id)
      else await services.submissions.publishFeedback(item.id)
      await resource.refresh()
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : 'Could not update dashboard feedback.')
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="flow support-inbox-page">
      <PageHeader title="Feedback & complaints" description="A private view of the notes people have shared with this workspace.">
        <Button variant="outline" disabled={resource.loading} onClick={() => void resource.refresh()}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </PageHeader>
      <ResourceStatus {...resource} />

      {resource.data && !resource.data.canReview && (
        <section className="submission-access-note">
          <span><InboxIcon size={22} /></span>
          <div><h2>This inbox is for workspace reviewers.</h2><p>Contact your workspace owner if you need access to submitted feedback and complaints.</p></div>
        </section>
      )}

      {resource.data?.canReview && (
        <>
          <div className="submission-summary" aria-label="Submission totals">
            <div><span>All submissions</span><strong>{entries.length}</strong></div>
            <div><span>Feedback notes</span><strong>{feedbackCount}</strong></div>
            <div><span>Complaints</span><strong>{complaintCount}</strong></div>
          </div>

          <section className="submission-list" aria-label="Submitted feedback and complaints">
            <div className="submission-list-head">
              <div><span className="submission-overline">Workspace inbox</span><h2>Shared with care</h2></div>
              <div className="submission-filters" role="group" aria-label="Filter submissions">
                {(['All', 'Feedback', 'Complaints'] as const).map((value) => (
                  <button type="button" key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value}</button>
                ))}
              </div>
            </div>
            {actionError && <p className="support-error submission-action-error" role="alert">{actionError}</p>}
            {rows.length ? rows.map((item) => <Submission key={item.id} item={item} busy={busyId === item.id} onTogglePublish={togglePublish} />) : (
              <div className="submission-empty">
                <span><InboxIcon size={22} /></span>
                <h3>{entries.length ? 'Nothing in this view yet' : 'Your inbox is ready'}</h3>
                <p>{entries.length ? 'Choose another filter to see more notes.' : 'Feedback and complaints will appear here after a successful submission.'}</p>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
