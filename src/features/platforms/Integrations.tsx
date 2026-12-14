import { useState } from 'react'
import { ArrowUpRight, Plug, Unplug } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Card, CardHead, PageHeader, PlatformIcon, ResourceStatus } from '@/components/shared/ui'
import { config } from '@/app/config'
import { useAuth } from '@/app/AuthContext'
import { platformInfo } from '@/constants/platforms'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import { notify, notifyError } from '@/stores/notifications'
import type { Account } from '@/types/content'
import { businessChannels } from '@/constants/businessChannels'
import type { BusinessPlatform, Platform } from '@/types/content'
import WordPressConnection from './WordPressConnection'
import { useWorkspace } from '@/stores/workspace'

const developerChannels = [{ id: 'linkedin' }, { id: 'reddit' }, { id: 'blog' }] as const

type ListedAccount = Omit<Account, 'platform'> & { platform: Platform | BusinessPlatform }

export default function Integrations() {
  const { session } = useAuth()
  const business = session?.workspaceRole === 'business'
  const channels = business ? businessChannels : developerChannels
  const preferredPlatforms = useWorkspace((state) => state.preferredPlatforms)
  const resource = useResource<ListedAccount[]>(services.platforms.list)
  const accounts = resource.data?.filter((account) => !account.id.startsWith('preview-'))
  const [confirm, setConfirm] = useState<ListedAccount>()
  const [busy, setBusy] = useState('')
  async function change(account: ListedAccount) {
    setBusy(account.id)
    try {
      await (account.connected
        ? services.platforms.disconnect(account.id)
        : services.platforms.connect(account.id))
      notify(account.connected ? 'Account disconnected.' : 'Account connected.')
      setConfirm(undefined)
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
        title="Connected Platforms"
        description={
          business
            ? 'Set up your business social channels.'
            : config.mock
              ? 'Manage demonstration accounts for LinkedIn, Reddit, and blogs.'
              : 'Manage publishing accounts for LinkedIn, Reddit, and blogs.'
        }
      />
      <ResourceStatus {...resource} />
      <section className="flow" aria-label={business ? 'Social channels' : 'Publishing channels'}>
        <div className="feature-grid">
          {channels.map((channel) => {
            const rows = accounts?.filter((account) => account.platform === channel.id)
            const { label, description } =
              'name' in channel
                ? { label: channel.name, description: channel.description }
                : platformInfo[channel.id]
            return (
              <Card key={channel.id} className="integration-card">
                <div className="integration-top">
                  {'icon' in channel ? (
                    <span className={'icon-tile ' + channel.tone} aria-hidden="true">
                      <channel.icon size={18} />
                    </span>
                  ) : (
                    <PlatformIcon platform={channel.id} />
                  )}
                  {channel.id !== 'blog' && (
                    <span className="badge badge-cancelled">In development</span>
                  )}
                </div>
                <CardHead title={label} description={description} />
                <p className="integration-preference">{preferredPlatforms.includes(channel.id) ? 'Selected in Settings · Preferred for new posts' : 'Optional · Not selected in Settings'}</p>
                <div className="integration-accounts">
                  <h3>Accounts</h3>
                  {rows?.length === 0 && <p>No accounts added yet</p>}
                  {rows?.map((account) => (
                    <div className="integration-row" key={account.id}>
                      <div>
                        <strong>{account.name || account.detail}</strong>
                        {account.name && account.detail && <p>{account.detail}</p>}
                      </div>
                      <span
                        className={
                          'badge ' + (account.connected ? 'badge-published' : 'badge-cancelled')
                        }
                      >
                        {account.connected ? 'Connected' : 'Disconnected'}
                      </span>
                      {channel.id === 'blog' && (account.connected || config.mock) && (
                        <Button
                          size="sm"
                          variant={account.connected ? 'outline' : 'default'}
                          disabled={!!busy}
                          onClick={() =>
                            account.connected ? setConfirm(account) : void change(account)
                          }
                        >
                          {account.connected ? <Unplug size={16} /> : <Plug size={16} />}
                          {busy === account.id
                            ? 'Updating...'
                            : account.connected
                              ? 'Disconnect'
                              : 'Connect demo account'}
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
                {channel.id !== 'blog' && (
                  <div className="integration-actions">
                    {'guide' in channel && (
                      <Button size="sm" variant="outline" asChild>
                        <a
                          href={channel.guide}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={label + ' setup guide'}
                        >
                          Setup guide <ArrowUpRight size={15} />
                        </a>
                      </Button>
                    )}
                    <Button size="sm" disabled type="button">
                      {rows?.length ? 'Connect another account' : 'Connect'}
                    </Button>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      </section>
      {!business && !config.mock && <WordPressConnection onConnect={resource.refresh} />}
      <Dialog
        open={!!confirm}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirm(undefined)
        }}
        title="Disconnect this account?"
        description="Scheduled posts for this account can fail while it is disconnected."
      >
        <div className="dialog-actions">
          <Button variant="outline" disabled={!!busy} onClick={() => setConfirm(undefined)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={!!busy}
            onClick={() => {
              if (confirm) void change(confirm)
            }}
          >
            Disconnect
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
