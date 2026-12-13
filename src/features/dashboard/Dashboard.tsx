import { useState } from 'react'
import { Link } from 'react-router'
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  FileText,
  Globe2,
  Layers3,
  ListTodo,
  Plug,
  Plus,
  Sparkles,
  Target,
} from 'lucide-react'
import { config } from '@/app/config'
import {
  Card,
  CardHead,
  Badge,
  Empty,
  PageHeader,
  PlatformIcon,
  ResourceStatus,
} from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { ActivityChart, Distribution } from '@/features/analytics/Charts'
import { weeklyProgress } from '@/features/consistency/progress'
import { useResource } from '@/hooks/useResource'
import { useWorkspace } from '@/stores/workspace'
import { useDeveloper } from '@/stores/developer'
import { services } from '@/services'
import { isBusinessPlatform } from '@/constants/businessChannels'
import { useAuth } from '@/app/AuthContext'
import { workspaceDisplayName } from '@/services/auth'
import { dateLabel } from '@/utils/content'
import PublishedFeedbackCarousel from '@/features/support/PublishedFeedbackCarousel'

const quick = [
  {
    title: 'Create a post',
    text: 'Write for multiple platforms',
    route: '/create',
    icon: Plus,
    tint: 'mint',
  },
  {
    title: 'Generate content',
    text: 'Turn an idea into drafts',
    route: '/studio',
    icon: Sparkles,
    tint: 'purple',
  },
  {
    title: 'Save an idea',
    text: 'Keep a topic for later',
    route: '/to-do?new=1',
    icon: ListTodo,
    tint: 'amber',
  },
  {
    title: 'Connect a platform',
    text: 'Manage publishing accounts',
    route: '/integrations',
    icon: Plug,
    tint: 'blue',
  },
]
export default function Dashboard() {
  const { name, goal, reminder } = useWorkspace()
  const { session } = useAuth()
  const business = session?.workspaceRole === 'business'
  const greetingName =
    workspaceDisplayName(session?.user, session?.workspaceRole) ??
    (business ? 'there' : name.trim().split(/\s+/)[0])
  const flags = useDeveloper((state) => state.flags)
  const analytics = useResource(services.analytics.overview)
  const accounts = useResource(services.platforms.list)
  const drafts = useResource(services.drafts.list)
  const recentDraft = drafts.data
    ?.filter((draft) => Boolean(draft.business) === business)
    .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))[0]
  const [range, setRange] = useState(30)
  const data = analytics.data
  const history = (data?.history ?? []).filter(
    ({ platform }) => isBusinessPlatform(platform) === business,
  )
  const connectedAccounts = accounts.data?.filter(
    ({ platform, connected }) => connected && isBusinessPlatform(platform) === business,
  )
  const published = history.filter((post) => post.status === 'Published')
  const scheduled = history
    .filter((post) => post.status === 'Scheduled')
    .sort((a, b) => (a.scheduledFor ?? '').localeCompare(b.scheduledFor ?? ''))
  const weekly = weeklyProgress(history)
  const engagement = published.reduce((sum, post) => sum + post.engagement, 0)
  const stats = [
    {
      label: 'Total Posts',
      value: published.length,
      note: 'Simulated publications',
      icon: Layers3,
      tint: 'mint',
      route: '/history',
    },
    {
      label: 'Scheduled',
      value: scheduled.length,
      note: 'In your publishing queue',
      icon: CalendarDays,
      tint: 'blue',
      route: flags.scheduling ? '/calendar' : '/history',
    },
    {
      label: 'Drafts',
      value: drafts.data?.filter((draft) => Boolean(draft.business) === business).length ?? 0,
      note: 'Ready to pick up',
      icon: FileText,
      tint: 'purple',
      route: '/drafts',
    },
    {
      label: 'Connected Platforms',
      value: business ? (connectedAccounts?.length ?? 0) : (data?.connectedCount ?? 0),
      note: 'Active connections',
      icon: Globe2,
      tint: 'amber',
      route: '/integrations',
    },
  ]
  return (
    <div className="dashboard flow">
      <PageHeader
        title="Home"
        description="A clear view of your content, schedule, and publishing activity."
      >
        {config.mock && (
          <span className="demo-label">
            <span /> Demo data
          </span>
        )}
      </PageHeader>
      <section className="welcome" aria-labelledby="welcome-title">
        <div className="welcome-content">
          <p className="welcome-kicker"><Sparkles size={14} /> Your next good idea starts here</p>
          <h2 id="welcome-title">Good to see you, {greetingName}.</h2>
          <p>Shape one idea into content worth sharing.</p>
          <div className="actions">
            <Button className="welcome-create" asChild>
              <Link to="/create">
                <Plus size={17} /> Create a post
              </Link>
            </Button>
            <Button className="welcome-continue" variant="outline" asChild>
              <Link to={recentDraft ? '/create?draft=' + recentDraft.id : '/drafts'}>
                <FileText size={16} /> Continue a draft <ArrowRight size={15} />
              </Link>
            </Button>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="welcome-orbit" />
          <div className="welcome-paper">
            <span className="welcome-paper-label">FIELD NOTES&nbsp; / &nbsp;01</span>
            <span className="welcome-paper-title">Ideas in<br />good company.</span>
            <span className="welcome-paper-rule" />
            <span className="welcome-paper-lines"><i /><i /><i /></span>
            <span className="welcome-paper-stamp"><Sparkles size={19} /></span>
          </div>
          <span className="welcome-art-spark">✳</span>
          <span className="welcome-art-dot" />
        </div>
      </section>
      <ResourceStatus {...analytics} />
      {data && (
        <div className="metrics-grid">
          {stats.map(({ label, value, note, icon: Icon, tint, route }) => (
            <Link className="card metric" key={label} to={route}>
              <div className="metric-top">
                <span className={'icon-tile tint-' + tint}>
                  <Icon size={18} />
                </span>
                <ArrowUpRight size={16} />
              </div>
              <span className="metric-label">{label}</span>
              <strong>{value.toLocaleString()}</strong>
              <small>{note}</small>
            </Link>
          ))}
        </div>
      )}
      <section className="home-actions" aria-labelledby="home-actions-title">
        <div className="home-section-heading">
          <div>
            <h2 id="home-actions-title">Ready for what's next?</h2>
            <p>Jump into a task and keep your ideas moving.</p>
          </div>
        </div>
        <div className="quick-grid">
          {quick.map(({ title, text, route, icon: Icon, tint }) => (
            <Link className="card quick-action" to={route} key={route}>
              <span className={'icon-tile tint-' + tint}>
                <Icon size={19} />
              </span>
              <div>
                <strong>{title}</strong>
                <small>{text}</small>
              </div>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
      {data && (
        <div className="dashboard-charts" data-guide="publishing">
          <Card>
            <CardHead title="Publishing Activity" description="Simulated posts published over time">
              <select
                aria-label="Publishing activity range"
                className="compact-select"
                value={range}
                onChange={(event) => setRange(Number(event.target.value))}
              >
                <option value={7}>Last 7 days</option>
                <option value={14}>Last 14 days</option>
                <option value={30}>Last 30 days</option>
              </select>
            </CardHead>
            <ActivityChart history={history} days={range} />
          </Card>
          <Card>
            <CardHead title="Platform Distribution" description="Published posts by channel" />
            <Distribution history={history} business={business} />
          </Card>
        </div>
      )}
      {data && (
        <div className="dashboard-charts">
          <Card>
            <CardHead title="Upcoming Posts" description="Your next scheduled publications">
              <Button variant="ghost" size="sm" asChild>
                <Link to={flags.scheduling ? '/calendar' : '/history'}>
                  View schedule <ArrowRight size={14} />
                </Link>
              </Button>
            </CardHead>
            {scheduled.length ? (
              <div className="rows">
                {scheduled.slice(0, 3).map((post) => (
                  <div className="data-row" key={post.id}>
                    <PlatformIcon platform={post.platform} />
                    <div className="row-main">
                      <strong>{post.title}</strong>
                      <small>{dateLabel(post.scheduledFor || post.date)}</small>
                    </div>
                    <Badge status={post.status} simulated={post.simulated} />
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                title="Nothing scheduled"
                description="Schedule your next post from the editor."
              />
            )}
          </Card>
          <Card>
            <CardHead title="Connected Accounts" description="Accounts available for publishing">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/integrations">
                  Manage <ArrowRight size={14} />
                </Link>
              </Button>
            </CardHead>
            <ResourceStatus {...accounts} />
            {connectedAccounts?.map((account) => (
              <div className="data-row" key={account.id}>
                <PlatformIcon platform={account.platform} />
                <div className="row-main">
                  <strong>{account.name}</strong>
                  <small>{account.detail}</small>
                </div>
                <span className="badge badge-published">
                  <Check size={12} /> Connected
                </span>
              </div>
            ))}
            {connectedAccounts?.length === 0 && (
              <Empty
                title="No connected accounts"
                description={
                  business
                    ? 'Set up a channel in Connected Platforms.'
                    : 'Connect a demo account to simulate publishing.'
                }
              />
            )}
          </Card>
        </div>
      )}
      {data && (
        <div className="dashboard-charts">
          <Card>
            <CardHead title="Recent Activity" description="Latest publishing status by platform">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/history">
                  View history <ArrowRight size={14} />
                </Link>
              </Button>
            </CardHead>
            {history.length ? (
              [...history]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 4)
                .map((post) => (
                  <div className="data-row" key={post.id}>
                    <PlatformIcon platform={post.platform} />
                    <div className="row-main">
                      <strong>{post.title}</strong>
                      <small>{dateLabel(post.date)}</small>
                    </div>
                    <Badge status={post.status} simulated={post.simulated} />
                  </div>
                ))
            ) : (
              <Empty
                title="No activity yet"
                description="Your publishing activity will appear here."
              />
            )}
          </Card>
          <Card data-guide="performance">
            <CardHead
              title="Performance & Goals"
              description="Engagement and publishing consistency"
            />
            <div className="data-row">
              <span className="icon-tile tint-purple">
                <Activity size={17} />
              </span>
              <div className="row-main">
                <strong>{engagement.toLocaleString()} engagements</strong>
                <small>Demonstration data</small>
              </div>
            </div>
            {flags.consistency && (
              <div className="goal">
                <div className="data-row">
                  <span className="icon-tile tint-mint">
                    <Target size={17} />
                  </span>
                  <div className="row-main">
                    <strong>Weekly publishing goal</strong>
                    <small>
                      {weekly} of {goal} posts completed this week
                    </small>
                  </div>
                </div>
                <progress value={Math.min(weekly, goal)} max={goal} />
                {reminder && <p className="muted">{reminder}</p>}
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/settings">
                    Edit goal <ArrowRight size={14} />
                  </Link>
                </Button>
              </div>
            )}
          </Card>
        </div>
      )}
      <PublishedFeedbackCarousel />
    </div>
  )
}
