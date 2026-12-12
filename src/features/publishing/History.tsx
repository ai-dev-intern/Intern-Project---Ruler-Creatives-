import { useState } from 'react'
import { Link } from 'react-router'
import { RotateCcw } from 'lucide-react'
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
import { config } from '@/app/config'
import { platformInfo } from '@/constants/platforms'
import { useAuth } from '@/app/AuthContext'
import { isBusinessPlatform } from '@/constants/businessChannels'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import { notify, notifyError } from '@/stores/notifications'
import { useDeveloper } from '@/stores/developer'
import { dateLabel } from '@/utils/content'

export default function History() {
  const { session } = useAuth()
  const business = session?.workspaceRole === 'business'
  const resource = useResource(services.publishing.history)
  const [filter, setFilter] = useState('All statuses')
  const [busy, setBusy] = useState('')
  const enabled = useDeveloper((state) => state.flags.publishing)
  const rows = resource.data?.filter(
    (item) =>
      isBusinessPlatform(item.platform) === business &&
      (item.platform === 'blog' || !item.simulated) &&
      (filter === 'All statuses' || filter === item.status),
  )
  async function retry(id: string) {
    setBusy(id)
    try {
      const item = await services.publishing.retry(id)
      notify(
        item.status === 'Published'
          ? 'Retry published successfully.'
          : item.error || 'The retry failed.',
        item.status === 'Published' ? 'success' : 'error',
      )
      await resource.refresh()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy('')
    }
  }
  return (
    <div className="flow">
      <PageHeader
        title="Publishing History"
        description={
          config.mock
            ? 'Follow each simulated publication, schedule, and failure.'
            : 'Follow publications, schedules, and failures across your platforms.'
        }
      >
        <Button asChild>
          <Link to="/create">Create post</Link>
        </Button>
      </PageHeader>
      <Card>
        <CardHead
          title="Publishing activity"
          description="Status is tracked separately for each platform."
        >
          <select
            className="compact-select"
            aria-label="Filter by publishing status"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            {['All statuses', 'Published', 'Scheduled', 'Failed', 'Cancelled'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </CardHead>
        <ResourceStatus {...resource} />
        {rows?.map((item) => (
          <div key={item.id} className="data-row history-row">
            <PlatformIcon platform={item.platform} />
            <div className="row-main">
              <strong>{item.title}</strong>
              <small>
                {platformInfo[item.platform].label} ·{' '}
                {dateLabel(
                  item.status === 'Scheduled' ? item.scheduledFor || item.date : item.date,
                )}
              </small>
              {item.error && <small className="text-danger">{item.error}</small>}
            </div>
            <Badge status={item.status} simulated={item.simulated} />
            {item.status === 'Failed' && enabled && (
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() => void retry(item.id)}
              >
                <RotateCcw size={14} />
                {busy === item.id ? 'Retrying…' : 'Retry'}
              </Button>
            )}
          </div>
        ))}
        {rows?.length === 0 && (
          <Empty
            title="No matching activity"
            description="Publishing and scheduling results will appear here."
          />
        )}
      </Card>
    </div>
  )
}
