import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarDays, Check } from 'lucide-react'
import { ResourceStatus } from '@/components/shared/ui'
import { businessChannels } from '@/constants/businessChannels'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import type { Account, Draft, Publication } from '@/types/content'
import { dateLabel } from '@/utils/content'
import PublishedFeedbackCarousel from '@/features/support/PublishedFeedbackCarousel'

type Props = {
  name: string
  scheduled?: Publication[]
  drafts?: Draft[]
  scheduling: boolean
  postStatus: ReactNode
  draftStatus: ReactNode
}

export default function BusinessOverview({
  name,
  scheduled,
  drafts,
  scheduling,
  postStatus,
  draftStatus,
}: Props) {
  const accounts = useResource<(Omit<Account, 'platform'> & { platform: string })[]>(
    services.platforms.list,
  )
  return (
    <div className="owner-overview">
      <section className="owner-greeting">
        <video
          className="owner-greeting-video"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
          tabIndex={-1}
        >
          <source src={`${import.meta.env.BASE_URL}business-greeting-waves.mp4`} type="video/mp4" />
        </video>
        <h1>Good to see you, {name}.</h1>
        <p>Manage your social posts in one place.</p>
      </section>
      <section>
        <h2>Social accounts</h2>
        <ResourceStatus {...accounts} />
        {accounts.data && (
          <div className="owner-accounts">
            {businessChannels.map(({ id, name: channel, icon: Icon, color }) => {
              const account = accounts.data?.find(
                (row) => row.platform === id && row.connected && !row.id.startsWith('preview-'),
              )
              return (
                <Link className="card owner-account" key={id} to="/integrations">
                  <Icon size={36} color={color} aria-hidden="true" />
                  <div>
                    <h3>{channel}</h3>
                    <p>{account ? account.name : 'Not connected'}</p>
                    {account ? (
                      <span>
                        <Check size={18} /> Connected
                      </span>
                    ) : (
                      <strong>Connect {id === 'youtube-shorts' ? 'YouTube' : channel}</strong>
                    )}
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>
      <div className="owner-lists">
        <section className="card">
          <header>
            <h2>Upcoming posts</h2>
            <Link to={scheduling ? '/calendar' : '/history'}>
              {scheduling ? 'View calendar' : 'View history'} <ArrowRight size={17} />
            </Link>
          </header>
          {postStatus}
          {scheduled?.length === 0 && (
            <p>
              No upcoming posts. <Link to="/create">Create a post</Link>
            </p>
          )}
          {scheduled?.slice(0, 3).map((post) => {
            const channel = businessChannels.find(({ id }) => String(post.platform) === id)
            return (
              <article key={post.id}>
                <h3>{post.title}</h3>
                <span>
                  {channel?.name} <CalendarDays size={16} />{' '}
                  {dateLabel(post.scheduledFor || post.date)}
                </span>
              </article>
            )
          })}
        </section>
        <section className="card">
          <header>
            <h2>Drafts</h2>
            <Link to="/drafts">
              View all <ArrowRight size={17} />
            </Link>
          </header>
          {draftStatus}
          {drafts?.length === 0 && <p>Your saved drafts will appear here.</p>}
          {drafts?.slice(0, 3).map((draft) => (
            <article key={draft.id} className="owner-draft">
              <h3>{draft.idea || 'Untitled draft'}</h3>
              <small>{draft.business ? 'Business platforms' : 'Developer platforms'}</small>
              <Link to={'/create?draft=' + encodeURIComponent(draft.id)}>
                Resume <ArrowRight size={17} />
              </Link>
            </article>
          ))}
        </section>
      </div>
      <PublishedFeedbackCarousel />
    </div>
  )
}
