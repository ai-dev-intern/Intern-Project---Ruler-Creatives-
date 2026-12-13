import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight } from 'lucide-react'
import { Card, CardHead, PageHeader } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { businessChannels } from '@/constants/businessChannels'
import { useWorkspace } from '@/stores/workspace'
import type { BusinessPlatform } from '@/types/content'

export default function BusinessStudio() {
  const workspace = useWorkspace()
  const [targets, setTargets] = useState<BusinessPlatform[]>(() => {
    const preferred = businessChannels
      .map(({ id }) => id)
      .filter((id) => workspace.preferredPlatforms.includes(id))
    return preferred.length ? preferred : businessChannels.map(({ id }) => id)
  })
  const navigate = useNavigate()

  function openComposer() {
    const query = new URLSearchParams(targets.map((target) => ['target', target]))
    void navigate({ pathname: '/create', search: query.toString() })
  }

  return (
    <div className="flow">
      <PageHeader
        title="Smart Content Studio"
        description="Choose the channels for your next post."
      />
      <Card className="settings-card form-stack">
        <CardHead
          title="Target platforms"
          description="Your selections will carry over to Create Post."
        />
        <fieldset className="platform-selects" aria-label="Target platforms">
          {businessChannels.map(({ id, name, tone, icon: Icon }) => (
            <label className="platform-option" key={id}>
              <span className={'icon-tile ' + tone} aria-hidden="true">
                <Icon size={17} />
              </span>
              <span>
                <strong>{name}</strong>
              </span>
              <input
                type="checkbox"
                checked={targets.includes(id)}
                onChange={(event) => {
                  setTargets(
                    event.target.checked
                      ? [...targets, id]
                      : targets.filter((target) => target !== id),
                  )
                }}
              />
            </label>
          ))}
        </fieldset>
        <div>
          <Button onClick={openComposer} disabled={targets.length === 0}>
            Continue to Create Post <ArrowRight size={16} />
          </Button>
        </div>
      </Card>
    </div>
  )
}
