import { useState } from 'react'
import { Card, CardHead, Empty, Field, PageHeader } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { config } from '@/app/config'
import { defaultFlags, scenarios, useDeveloper, type Flag, type Scenario } from '@/stores/developer'
import { notify, notifyError } from '@/stores/notifications'
import { repository, services } from '@/services'
import { relativeDay, sampleAccounts, sampleData } from '@/mocks/seed'
import { emptyVersion } from '@/types/content'

const flagNames: Record<Flag, string> = {
  interview: 'Interview-to-Post',
  intelligence: 'Platform intelligence',
  readiness: 'Readiness checker',
  consistency: 'Consistency assistant',
  scheduling: 'Scheduling',
  publishing: 'Publishing',
}
export default function Developer() {
  const { flags, toggle, scenario, setScenario, logs, clear } = useDeveloper()
  const [reset, setReset] = useState(false)
  const [busy, setBusy] = useState(false)
  function seed(mode: string) {
    try {
      const db = repository.read()
      if (mode === 'sample') repository.save(sampleData())
      if (mode === 'reset') {
        repository.save({
          accounts: sampleAccounts.map((account) => ({ ...account, connected: false })),
          drafts: [],
          history: [],
          postTasks: [],
          submissions: [],
        })
        clear()
        setScenario('Success')
      }
      if (mode === 'connected' || mode === 'disconnected')
        repository.save({
          ...db,
          accounts: db.accounts.map((account) => ({ ...account, connected: mode === 'connected' })),
        })
      if (mode === 'scheduled' || mode === 'failed')
        repository.save({
          ...db,
          history: [
            {
              id: crypto.randomUUID(),
              platform: 'linkedin',
              accountId: 'li-alex',
              title: 'Demo publishing fixture',
              date: new Date().toISOString(),
              status: mode === 'scheduled' ? 'Scheduled' : 'Failed',
              scheduledFor: mode === 'scheduled' ? relativeDay(1) : undefined,
              engagement: 0,
              version: { ...emptyVersion, body: 'This is a simulated publishing fixture.' },
              error: mode === 'failed' ? 'Simulated platform rejection.' : undefined,
            },
            ...db.history,
          ],
        })
      setReset(false)
      notify('Demonstration data updated.')
    } catch (error) {
      notifyError(error)
    }
  }
  return (
    <div className="flow">
      <PageHeader
        title="Developer Tools"
        description="Exercise service responses and inspect safe metadata for development requests."
      />
      <div className="dashboard-charts">
        <Card>
          <CardHead title="Environment" />
          <dl className="env-grid">
            <dt>Application mode</dt>
            <dd>{config.mode}</dd>
            <dt>Mock API</dt>
            <dd>{config.mock ? 'Enabled' : 'Disabled'}</dd>
            <dt>Backend URL</dt>
            <dd>{new URL(config.backendUrl, window.location.origin).origin}</dd>
            <dt>Application version</dt>
            <dd>{config.version}</dd>
            <dt>Adapters</dt>
            <dd>LocalStorage mock, HTTP gateway</dd>
          </dl>
        </Card>
        <Card>
          <CardHead
            title="API simulator"
            description="Applies to subsequent mock requests until you change it."
          />
          <div className="form-stack">
            <Field label="Response scenario">
              <select
                value={scenario}
                disabled={!config.mock || busy}
                onChange={(event) => setScenario(event.target.value as Scenario)}
              >
                {scenarios.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </Field>
            <div>
              <Button
                variant="outline"
                disabled={!config.mock || busy}
                onClick={async () => {
                  setBusy(true)
                  try {
                    await services.platforms.list()
                    notify('Test request completed.')
                  } catch (error) {
                    notifyError(error)
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Send test request
              </Button>
            </div>
          </div>
        </Card>
      </div>
      <div className="dashboard-charts">
        <Card>
          <CardHead
            title="Mock data controls"
            description="Create fixtures for testing the publishing workflow."
          />
          <div className="actions">
            <Button variant="outline" disabled={!config.mock} onClick={() => seed('sample')}>
              Load sample data
            </Button>
            <Button variant="outline" disabled={!config.mock} onClick={() => seed('connected')}>
              Connect all accounts
            </Button>
            <Button variant="outline" disabled={!config.mock} onClick={() => seed('disconnected')}>
              Disconnect all accounts
            </Button>
            <Button variant="outline" disabled={!config.mock} onClick={() => seed('scheduled')}>
              Add scheduled post
            </Button>
            <Button variant="outline" disabled={!config.mock} onClick={() => seed('failed')}>
              Add failed post
            </Button>
            <Button variant="danger" disabled={!config.mock} onClick={() => setReset(true)}>
              Reset demo data
            </Button>
          </div>
        </Card>
        <Card>
          <CardHead
            title="Feature flags"
            description="Changes apply for this development session."
          />
          {Object.keys(defaultFlags).map((key) => (
            <label className="data-row flag-row" key={key}>
              <span className="row-main">{flagNames[key as Flag]}</span>
              <input
                type="checkbox"
                checked={flags[key as Flag]}
                onChange={() => toggle(key as Flag)}
              />
            </label>
          ))}
        </Card>
      </div>
      <Card>
        <CardHead
          title="Request inspector"
          description="Payloads and responses are summarized to protect workspace content."
        >
          <Button variant="outline" size="sm" disabled={!logs.length} onClick={clear}>
            Clear requests
          </Button>
        </CardHead>
        {!logs.length && (
          <Empty
            title="No requests recorded"
            description="Send a test request or use a feature that calls the mock API."
          />
        )}
        {logs.map((log) => (
          <details key={log.id} className="log-row">
            <summary>
              <span>
                {log.method} {log.endpoint}
              </span>
              <span>
                {log.status} · {log.duration} ms
              </span>
            </summary>
            <div className="log-payload">
              <pre>{JSON.stringify(log.payload, null, 2)}</pre>
              <pre>{JSON.stringify(log.response, null, 2)}</pre>
            </div>
          </details>
        ))}
      </Card>
      <Dialog
        open={reset}
        onOpenChange={setReset}
        title="Reset demonstration data?"
        description="This clears drafts, post tasks, publishing history, and demo connections from this browser."
      >
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => setReset(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => seed('reset')}>
            Reset demo data
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
