import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { ArrowRight, BriefcaseBusiness, Code2, Sparkles } from 'lucide-react'
import { config } from '@/app/config'
import { useAuth } from '@/app/AuthContext'
import { Card, CardHead, Field, ResourceStatus } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import {
  auth,
  profileDisplayName,
  workspaceTypes,
  type AuthUser,
  type WorkspaceRole,
} from '@/services/auth'

const choices = [
  {
    role: 'developer',
    description: 'Share project updates, technical lessons, and releases.',
    icon: Code2,
    color: 'tint-blue',
  },
  {
    role: 'business',
    description: 'Plan campaigns, product announcements, and company content.',
    icon: BriefcaseBusiness,
    color: 'tint-mint',
  },
] as const

export default function SetUpProfile() {
  const { session, ready } = useAuth()
  if (!config.authEnabled) return <Navigate to="/" replace />
  if (!ready) return <ResourceStatus loading error="" refresh={() => undefined} />
  if (!session) return <Navigate to="/sign-in" replace />
  if (session.recovery) return <Navigate to="/auth/callback" replace />
  if (session.workspaceRole) return <Navigate to="/" replace />
  return (
    <ProfileForm
      key={session.user.id}
      user={session.user}
      previousRole={session.workspaceRoleHint}
    />
  )
}

function ProfileForm({ user, previousRole }: { user: AuthUser; previousRole?: WorkspaceRole }) {
  const [displayName, setDisplayName] = useState(() => profileDisplayName(user))
  const [workspaceRole, setWorkspaceRole] = useState(previousRole)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!workspaceRole || saving) return
    setSaving(true)
    setError('')
    try {
      await auth.saveProfile({ displayName, workspaceRole })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save your profile. Try again.')
      setSaving(false)
    }
  }

  return (
    <main className="auth-page">
      <Card className="auth-card workspace-role-card">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={20} />
        </div>
        <CardHead title="Set up your profile" />
        <form className="form-stack" onSubmit={submit}>
          <Field label="Display name">
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              autoComplete="name"
              maxLength={80}
              disabled={saving}
              required
            />
          </Field>
          <fieldset className="workspace-role-options" disabled={saving}>
            <legend>Workspace type</legend>
            {choices.map(({ role, description, icon: Icon, color }) => (
              <label key={role} className="workspace-role-option">
                <span className={'icon-tile ' + color} aria-hidden="true">
                  <Icon size={19} />
                </span>
                <span>
                  <strong id={role + '-role-label'}>{workspaceTypes[role]}</strong>
                  <small id={role + '-role-description'}>{description}</small>
                </span>
                <input
                  type="radio"
                  name="workspace"
                  checked={workspaceRole === role}
                  aria-labelledby={role + '-role-label'}
                  aria-describedby={role + '-role-description'}
                  onChange={() => setWorkspaceRole(role)}
                  required
                />
              </label>
            ))}
          </fieldset>
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" disabled={saving || !workspaceRole || !displayName.trim()}>
            {saving ? 'Saving profile...' : 'Continue to workspace'}
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </form>
      </Card>
    </main>
  )
}
