import { useState } from 'react'
import { Activity, Layers3, Target } from 'lucide-react'
import { config } from '@/app/config'
import { Card, CardHead, PageHeader, ResourceStatus } from '@/components/shared/ui'
import { useAuth } from '@/app/AuthContext'
import { isBusinessPlatform } from '@/constants/businessChannels'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import { useWorkspace } from '@/stores/workspace'
import { useDeveloper } from '@/stores/developer'
import { weeklyProgress } from '@/features/consistency/progress'
import { ActivityChart, Distribution } from './Charts'

export default function Analytics() {
  const { session } = useAuth()
  const business = session?.workspaceRole === 'business'
  const resource = useResource(services.analytics.overview)
  const [days, setDays] = useState(30)
  const goal = useWorkspace((state) => state.goal)
  const consistency = useDeveloper((state) => state.flags.consistency)
  const history = (resource.data?.history ?? []).filter(
    ({ platform }) => isBusinessPlatform(platform) === business,
  )
  const published = history.filter((item) => item.status === 'Published')
  const stats = [
    { label: 'Published posts', value: published.length, icon: Layers3, tint: 'mint' },
    ...(config.mock
      ? [{
          label: 'Demo engagements',
          value: published.reduce((sum, item) => sum + item.engagement, 0).toLocaleString(),
          icon: Activity,
          tint: 'purple',
        }]
      : []),
    ...(consistency
      ? [
          {
            label: 'Weekly goal',
            value: weeklyProgress(history) + ' / ' + goal,
            icon: Target,
            tint: 'amber',
          },
        ]
      : []),
  ]
  return (
    <div className="flow">
      <PageHeader
        title="Content Analytics"
        description="Explore publishing activity across platforms."
      />
      <ResourceStatus {...resource} />
      {resource.data && (
        <>
          <div className="feature-grid">
            {stats.map(({ label, value, icon: Icon, tint }) => (
              <Card className="metric" key={label}>
                <span className={'icon-tile tint-' + tint}>
                  <Icon size={18} />
                </span>
                <span className="metric-label">{label}</span>
                <strong>{value}</strong>
              </Card>
            ))}
          </div>
          <div className="dashboard-charts">
            <Card>
              <CardHead title="Publishing Activity" description="Posts published over time">
                <select
                  className="compact-select"
                  aria-label="Time period"
                  value={days}
                  onChange={(event) => setDays(Number(event.target.value))}
                >
                  <option value={7}>Last 7 days</option>
                  <option value={14}>Last 14 days</option>
                  <option value={30}>Last 30 days</option>
                </select>
              </CardHead>
              <ActivityChart history={history} days={days} />
            </Card>
            <Card>
              <CardHead title="Platform Distribution" description="Published posts by channel" />
              <Distribution history={history} business={business} />
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
