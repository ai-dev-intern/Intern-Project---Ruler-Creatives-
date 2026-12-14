import { useState } from 'react'
import { Link } from 'react-router'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import {
  Card,
  CardHead,
  Empty,
  PageHeader,
  PlatformIcon,
  ResourceStatus,
} from '@/components/shared/ui'
import { businessChannels } from '@/constants/businessChannels'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'
import { notify, notifyError } from '@/stores/notifications'
import type { Draft } from '@/types/content'
import { dateLabel } from '@/utils/content'

export default function Drafts() {
  const resource = useResource(services.drafts.list)
  const drafts = resource.data
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<Draft>()
  const [busy, setBusy] = useState(false)
  const rows = drafts?.filter(
    (item) =>
      item.idea.toLowerCase().includes(search.toLowerCase().trim()) ||
      item.poster?.design.headline.toLowerCase().includes(search.toLowerCase().trim()) ||
      Object.values(item.business?.posts ?? {}).some((post) =>
        post.title.toLowerCase().includes(search.toLowerCase().trim()),
      ) ||
      item.selected.some((platform) =>
        item.versions[platform].title.toLowerCase().includes(search.toLowerCase().trim()),
      ),
  )
  async function perform(action: () => Promise<unknown>, confirmation: string) {
    setBusy(true)
    try {
      await action()
      setSelected(undefined)
      notify(confirmation)
      await resource.refresh()
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flow">
      <PageHeader title="Drafts" description="Pick up where you left off with your saved drafts.">
        <Button asChild>
          <Link to="/create">
            <Plus size={17} /> New draft
          </Link>
        </Button>
      </PageHeader>
      <Card>
        <CardHead
          title="Saved drafts"
          description={(drafts?.length ?? 0) + ' drafts in your workspace'}
        >
          <div className="search-input">
            <Search size={16} />
            <input
              aria-label="Search drafts"
              placeholder="Search drafts…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </CardHead>
        <ResourceStatus {...resource} />
        {rows?.map((draft) => (
          <div className="data-row" key={draft.id}>
            <div className="row-main">
              <Link className="row-link" to={'/create?draft=' + draft.id}>
                {(draft.idea || draft.poster?.design.headline || '').slice(0, 100) || 'Untitled draft'}
              </Link>
              <small>
                {draft.business ? 'Business draft' : 'Developer draft'} · Edited {dateLabel(draft.updatedAt)}
              </small>
            </div>
            <div className="row-platforms">
              {draft.business &&
                businessChannels
                  .filter(({ id }) => draft.business?.selected.includes(id))
                  .map(({ id, name, icon: Icon, tone }) => (
                    <span
                      className={'icon-tile ' + tone}
                      key={id}
                      title={name}
                      aria-label={name}
                      role="img"
                    >
                      <Icon size={15} aria-hidden="true" />
                    </span>
                  ))}
              {draft.selected.map((platform) => (
                <PlatformIcon key={platform} platform={platform} small />
              ))}
            </div>
            <div className="actions row-actions">
              <Button variant="ghost" size="icon" aria-label="Edit draft" asChild>
                <Link to={'/create?draft=' + draft.id}>
                  <Pencil size={16} />
                </Link>
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Delete draft"
                disabled={busy}
                onClick={() => setSelected(draft)}
              >
                <Trash2 size={16} />
              </Button>
            </div>
          </div>
        ))}
        {rows?.length === 0 && (
          <Empty
            title={search ? 'No matching drafts' : 'No drafts yet'}
            description={
              search ? 'Try another search term.' : 'Start a post to save your first draft.'
            }
            route={search ? undefined : '/create'}
            action="Create a post"
          />
        )}
      </Card>
      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open && !busy) setSelected(undefined)
        }}
        title="Delete draft?"
        description="This removes the saved draft from your workspace."
      >
        <div className="dialog-actions">
          <Button variant="outline" disabled={busy} onClick={() => setSelected(undefined)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => {
              if (selected)
                void perform(() => services.drafts.remove(selected.id), 'Draft deleted.')
            }}
          >
            Delete draft
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
