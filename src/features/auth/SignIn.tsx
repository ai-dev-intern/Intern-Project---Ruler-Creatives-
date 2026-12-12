import { Navigate } from 'react-router'
import { ArrowRight, Github, Sparkles } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { config } from '@/app/config'
import { useAuth } from '@/app/AuthContext'
import { Button } from '@/components/ui/button'
import { Card, CardHead, Field } from '@/components/shared/ui'
import { auth } from '@/services/auth'
import ResetPassword from './ResetPassword'

type Mode = 'signup' | 'login' | 'verify' | 'reset'

export default function SignIn() {
  const { session, ready, error: restoreError } = useAuth()
  const [email, setEmail] = useState(() => auth.lastEmail)
  const [mode, setMode] = useState<Mode>(() => (auth.lastEmail ? 'login' : 'signup'))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState<'form' | 'github' | 'resend' | null>(null)
  const signup = mode === 'signup'
  const verifying = mode === 'verify'

  const resetting = mode === 'reset'
  if (session?.recovery) return <ResetPassword />
  if (session) return <Navigate to={session.workspaceRole ? '/' : '/setup-profile'} replace />

  function changeMode(next: Mode) {
    setMode(next)
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const resend = verifying && (event.nativeEvent as SubmitEvent).submitter?.id === 'resend-code'
    const emailInput = formElement.elements.namedItem('email') as HTMLInputElement
    if (!emailInput.reportValidity()) return
    const form = new FormData(formElement)
    const credentials = {
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    }
    const username = String(form.get('username') ?? '').trim()
    if (signup && !username) {
      setError('Enter a username.')
      return
    }
    setPending(resend ? 'resend' : 'form')
    setError('')
    setNotice('')
    try {
      if (resend) {
        await auth.resendSignupCode(credentials.email)
        setNotice('If this email needs verification, a new code is on its way.')
      } else if (resetting) {
        await auth.requestPasswordReset(credentials.email)
        setNotice('If an account exists for that email, a password reset link is on its way.')
      } else if (verifying) {
        await auth.verifyEmail(credentials.email, String(form.get('code')))
      } else if (signup) {
        const session = await auth.signUp({ ...credentials, username })
        if (!session) changeMode('verify')
      } else {
        await auth.signIn(credentials)
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not complete authentication. Try again.',
      )
    } finally {
      setPending(null)
    }
  }

  return (
    <main className="auth-page">
      <Card className="auth-card">
        <div className="brand-mark" aria-hidden="true">
          <Sparkles size={20} />
        </div>
        <CardHead
          title={
            resetting
              ? 'Reset your password'
              : verifying
                ? 'Verify your email'
                : signup
                  ? 'Create your account'
                  : 'Log in'
          }
          description={
            resetting
              ? 'Enter your email address to request a password reset link.'
              : verifying
                ? 'Enter the six-digit verification code sent to your email address.'
                : signup
                  ? `Get started with ${config.name}.`
                  : `Welcome back to ${config.name}.`
          }
        />
        {!config.supabaseUrl || !config.supabaseAnonKey ? (
          <p role="alert" className="text-danger">
            Account access is unavailable. Contact your workspace administrator.
          </p>
        ) : (
          <>
            {notice && (
              <p className="auth-notice" role="status">
                {notice}
              </p>
            )}
            {(error || (!notice && restoreError)) && (
              <p className="auth-error" role="alert">
                {error || restoreError}
              </p>
            )}
            <form key={mode} className="form-stack" onSubmit={submit}>
              {signup && (
                <Field label="Username">
                  <input name="username" autoComplete="nickname" maxLength={80} required />
                </Field>
              )}
              <Field label="Email address">
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </Field>
              {verifying ? (
                <Field label="Verification code">
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                  />
                </Field>
              ) : (
                !resetting && (
                  <Field label="Password">
                    <input
                      type="password"
                      name="password"
                      autoComplete={signup ? 'new-password' : 'current-password'}
                      required
                    />
                  </Field>
                )
              )}
              <Button type="submit" disabled={!ready || !!pending}>
                {resetting
                  ? pending === 'form'
                    ? 'Sending...'
                    : 'Send reset link'
                  : verifying
                    ? pending === 'form'
                      ? 'Verifying...'
                      : 'Verify email'
                    : pending === 'form'
                      ? signup
                        ? 'Creating account...'
                        : 'Logging in...'
                      : signup
                        ? 'Create account'
                        : 'Log in'}
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
              {verifying && (
                <Button
                  id="resend-code"
                  type="submit"
                  formNoValidate
                  variant="outline"
                  disabled={!ready || !!pending}
                >
                  {pending === 'resend' ? 'Sending code...' : 'Resend code'}
                </Button>
              )}
            </form>
            {verifying || resetting ? (
              <Button variant="ghost" disabled={!!pending} onClick={() => changeMode('login')}>
                Back to login
              </Button>
            ) : (
              <>
                <div className="auth-alternative">
                  <span>or</span>
                </div>
                <Button
                  variant="outline"
                  disabled={!ready || !!pending}
                  onClick={() => {
                    setPending('github')
                    setError('')
                    void auth.signInWithGitHub().catch((cause: unknown) => {
                      setError(
                        cause instanceof Error ? cause.message : 'Could not start GitHub sign-in.',
                      )
                      setPending(null)
                    })
                  }}
                >
                  <Github size={17} />{' '}
                  {pending === 'github' ? 'Redirecting…' : 'Continue with GitHub'}
                </Button>
                <div className="auth-switch">
                  <span>{signup ? 'Already have an account?' : 'New to ' + config.name + '?'}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!!pending}
                    onClick={() => changeMode(signup ? 'login' : 'signup')}
                  >
                    {signup ? 'Log in' : 'Create a new account'}
                  </Button>
                </div>
                {!signup && (
                  <div className="auth-switch">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!!pending}
                      onClick={() => changeMode('reset')}
                    >
                      Forgot password?
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!!pending}
                      onClick={() => changeMode('verify')}
                    >
                      Enter a verification code
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </Card>
    </main>
  )
}
