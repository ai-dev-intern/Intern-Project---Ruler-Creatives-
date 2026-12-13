import { Link } from 'react-router'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  FileText,
  Layers3,
  ListTodo,
  Plug,
  Plus,
  Sparkles,
  Zap,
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
import { useResource } from '@/hooks/useResource'
import { useWorkspace } from '@/stores/workspace'
import { useDeveloper } from '@/stores/developer'
import { services } from '@/services'
import { isBusinessPlatform } from '@/constants/businessChannels'
import { dateLabel } from '@/utils/content'
import { useAuth } from '@/app/AuthContext'
import { workspaceDisplayName } from '@/services/auth'
import PublishedFeedbackCarousel from '@/features/support/PublishedFeedbackCarousel'
import BusinessOverview from './BusinessOverview'
import GreetingVideo from './GreetingVideo'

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
  const { name, theme } = useWorkspace()
  const { session } = useAuth()
  const business = session?.workspaceRole === 'business'
  const greetingName =
    workspaceDisplayName(session?.user, session?.workspaceRole) ??
    (business ? 'there' : name.trim().split(/\s+/)[0])
  const flags = useDeveloper((state) => state.flags)
  const analytics = useResource(services.analytics.overview)
  const drafts = useResource(services.drafts.list)
  const workspaceDrafts = drafts.data?.slice().sort((first, second) => second.updatedAt.localeCompare(first.updatedAt))
  const recentDraft = workspaceDrafts?.[0]
  const data = analytics.data
  const history = (data?.history ?? []).filter(
    ({ platform }) => isBusinessPlatform(platform) === business,
  )
  const published = history.filter((post) => post.status === 'Published')
  const scheduled = history
    .filter((post) => post.status === 'Scheduled')
    .sort((a, b) => (a.scheduledFor ?? '').localeCompare(b.scheduledFor ?? ''))
  if (business) {
    return (
      <BusinessOverview
        name={greetingName}
        scheduled={data ? scheduled : undefined}
        drafts={workspaceDrafts}
        scheduling={flags.scheduling}
        postStatus={<ResourceStatus {...analytics} />}
        draftStatus={<ResourceStatus {...drafts} />}
      />
    )
  }
  const stats = [
    {
      label: 'Total Posts',
      value: published.length,
      note: config.mock ? 'Simulated publications' : 'From your publishing history',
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
      value: drafts.data?.length ?? 0,
      note: 'Ready to pick up',
      icon: FileText,
      tint: 'purple',
      route: '/drafts',
    },
  ]
  return (
    <div className="dashboard flow" data-developer-dark={theme === 'dark' || undefined}>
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
      <section className="welcome greeting-banner" aria-labelledby="welcome-title">
        <GreetingVideo file="developer-binary-rain.mp4" />
        <div className="welcome-content">
          <p className="welcome-kicker"><Sparkles size={14} /> Your next good idea starts here</p>
          <h2 id="welcome-title">Good to see you, <br /><span>{greetingName}</span>.</h2>
          <p>Shape one idea into content worth sharing.</p>
          <div className="actions">
            <Button className="welcome-create" asChild>
              <Link to="/create">
                <Plus size={17} /> Create a post
                <ArrowRight size={15} />
              </Link>
            </Button>
            <Button className="welcome-continue" variant="outline" asChild>
              <Link to={recentDraft ? '/create?draft=' + recentDraft.id : '/drafts'}>
                <FileText size={16} /> Continue a draft <ArrowRight size={15} />
              </Link>
            </Button>
          </div>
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
              <svg className={'metric-wave tint-' + tint} viewBox="0 0 200 90" aria-hidden="true">
                <defs>
                  <linearGradient id={'wave-' + tint} x2="0" y2="1">
                    <stop stopColor="currentColor" stopOpacity=".25" />
                    <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path fill={'url(#wave-' + tint + ')'} stroke="currentColor" d="M0 85 Q25 85 46 65 C67 43 72 80 104 42 S141 61 165 28 Q180 9 202 8 V95 H0" />
              </svg>
            </Link>
          ))}
        </div>
      )}
      <section className="home-actions" aria-labelledby="home-actions-title">
        <div className="home-section-heading">
          <Zap size={32} fill="currentColor" aria-hidden="true" />
          <svg className="action-waves" viewBox="0 0 600 100" aria-hidden="true">
            {Array.from({ length: 22 }, (_, i) => (
              <path key={i} d={`M0 105 C180 ${115 - i * 3} ${290 + i * 8} ${-90 + i * 4} 600 110`} />
            ))}
          </svg>
          <div>
            <h2 id="home-actions-title">Ready for what's next?</h2>
            <p>Jump into a task and keep your ideas moving.</p>
          </div>
          <Button asChild>
            <a href="#dashboard-actions">Explore Dashboard <ArrowRight size={16} /></a>
          </Button>
        </div>
        <div className="quick-grid" id="dashboard-actions">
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
            <Empty title="Nothing scheduled" description="Schedule your next post from the editor." />
          )}
        </Card>
      )}
      <PublishedFeedbackCarousel />
    </div>
  )
}
