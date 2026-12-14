import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  Badge,
  Card,
  CardHead,
  Empty,
  PageHeader,
  PlatformIcon,
  ResourceStatus,
} from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useAuth } from '@/app/AuthContext'
import { isBusinessPlatform } from '@/constants/businessChannels'
import { platformInfo } from '@/constants/platforms'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import { notify, notifyError } from '@/stores/notifications'
import type { Publication } from '@/types/content'
import { dateLabel, dayKey, exportText } from '@/utils/content'

export default function Calendar() {
  const { session } = useAuth()
  const business = session?.workspaceRole === 'business'
  const resource = useResource(services.publishing.history)
  const { refresh } = resource
  useEffect(() => {
    function refreshVisibleCalendar() {
      if (document.visibilityState === 'visible') void refresh()
    }
    const timer = window.setInterval(refreshVisibleCalendar, 30_000)
    document.addEventListener('visibilitychange', refreshVisibleCalendar)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshVisibleCalendar)
    }
  }, [refresh])
  const [month, setMonth] = useState(() => new Date())
  const [selected, setSelected] = useState(() => dayKey(new Date()))
  const [cancelId, setCancel] = useState<string>()
  const [busy, setBusy] = useState(false)
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const offset = (first.getDay() + 6) % 7
  const postsByDay = new Map<string, { item: Publication; time: string }[]>()
  for (const post of resource.data ?? []) {
    if (isBusinessPlatform(post.platform) !== business || post.simulated) continue
    const time =
      post.status === 'Published'
        ? post.date
        : post.status === 'Scheduled'
          ? post.scheduledFor
          : undefined
    if (!time) continue
    const date = new Date(time)
    if (!Number.isFinite(date.getTime())) continue
    const key = dayKey(date)
    const posts = postsByDay.get(key) ?? []
    posts.push({ item: post, time })
    postsByDay.set(key, posts)
  }
  const rows = (postsByDay.get(selected) ?? []).sort(
    (a, b) => Date.parse(a.time) - Date.parse(b.time),
  )
  const cancel = rows.find(({ item }) => item.id === cancelId && item.status === 'Scheduled')?.item
  const monthLabel = month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  function move(step: number) {
    const value = new Date(month.getFullYear(), month.getMonth() + step, 1)
    setMonth(value)
    setSelected(dayKey(value))
  }
  return (
    <div className="flow">
      <PageHeader
        title="Content Calendar"
        description="Review past and upcoming posts in your local timezone."
      />
      <ResourceStatus {...resource} />
      <div className="dashboard-charts calendar-grid">
        <Card>
          <CardHead title={monthLabel} description="Publications by date">
            <div className="actions">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Previous month"
                onClick={() => move(-1)}
              >
                <ChevronLeft size={18} />
              </Button>
              <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => move(1)}>
                <ChevronRight size={18} />
              </Button>
            </div>
          </CardHead>
          <div className="calendar-days">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
              <div key={day} className="weekday">
                {day}
              </div>
            ))}
            {Array.from({ length: offset }, (_, index) => (
              <span key={'gap-' + index} />
            ))}
            {Array.from({ length: count }, (_, index) => {
              const date = new Date(month.getFullYear(), month.getMonth(), index + 1)
              const key = dayKey(date)
              const total = postsByDay.get(key)?.length ?? 0
              return (
                <button
                  className={'day-cell ' + (selected === key ? 'selected' : '')}
                  key={key}
                  aria-pressed={selected === key}
                  aria-label={
                    date.toLocaleDateString() + ', ' + total + (total === 1 ? ' post' : ' posts')
                  }
                  onClick={() => setSelected(key)}
                >
                  {index + 1}
                  {total > 0 && (
                    <span>
                      {total}{' '}
                      <span className="calendar-post-label">{total === 1 ? 'post' : 'posts'}</span>
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </Card>
        <Card>
          <CardHead
            title={new Date(selected + 'T12:00:00').toLocaleDateString(undefined, {
              month: 'long',
              day: 'numeric',
            })}
            description="Posts for this day"
          />
          {rows.map(({ item, time }) => (
            <div key={item.id} className="calendar-entry">
              <div className="data-row">
                <PlatformIcon platform={item.platform} />
                <div className="row-main">
                  <strong>{item.title}</strong>
                  <small>
                    {platformInfo[item.platform].label} · {dateLabel(time)}
                  </small>
                </div>
                <Badge status={item.status} />
              </div>
              <details>
                <summary>View post details</summary>
                <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {(item.version && exportText(item.platform, item.version).trim()) ||
                    'No saved post text.'}
                </p>
                {item.version?.mediaName && (
                  <p style={{ overflowWrap: 'anywhere' }}>Attachment: {item.version.mediaName}</p>
                )}
              </details>
              {item.status === 'Scheduled' && (
                <Button variant="ghost" size="sm" onClick={() => setCancel(item.id)}>
                  Cancel scheduled post
                </Button>
              )}
            </div>
          ))}
          {!rows.length && (
            <Empty
              title="No posts for this day"
              description="Choose another day or schedule a new post."
            />
          )}
        </Card>
      </div>
      <Dialog
        open={!!cancel}
        onOpenChange={(open) => {
          if (!open && !busy) setCancel(undefined)
        }}
        title="Cancel scheduled post?"
        description="The publication will be marked as cancelled in your history."
      >
        <div className="dialog-actions">
          <Button variant="outline" disabled={busy} onClick={() => setCancel(undefined)}>
            Keep scheduled
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (!cancel) return
              setBusy(true)
              try {
                await services.scheduling.cancel(cancel.id)
                setCancel(undefined)
                notify('Scheduled post cancelled.')
                await resource.refresh()
              } catch (error) {
                notifyError(error)
              } finally {
                setBusy(false)
              }
            }}
          >
            Cancel post
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
