import { useState, type FormEvent } from 'react'
import { ArrowRight, Heart, MessageSquareText, Send, Star } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { config } from '@/app/config'
import { services } from '@/services'
import { useAuth } from '@/app/AuthContext'
import { githubProfileName, profileDisplayName } from '@/services/auth'
import { useWorkspace } from '@/stores/workspace'

const ratings = [
  { value: 1, label: 'Not great', detail: 'We’d love to understand what felt off.' },
  { value: 2, label: 'Could be better', detail: 'What would make your next visit easier?' },
  { value: 3, label: 'It was okay', detail: 'Tell us what would make it more useful.' },
  { value: 4, label: 'Pretty good', detail: 'What would make it even better?' },
  { value: 5, label: 'Loved it', detail: 'What worked especially well for you?' },
]

export default function Feedback() {
  const { session } = useAuth()
  const workspaceName = useWorkspace((state) => state.name)
  const [rating, setRating] = useState(0)
  const [suggestion, setSuggestion] = useState('')
  const [sharePublicly, setSharePublicly] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [savedId, setSavedId] = useState('')
  const selected = ratings.find((item) => item.value === rating)
  const username = session
    ? githubProfileName(session.user, profileDisplayName(session.user)) || profileDisplayName(session.user)
    : workspaceName

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (rating < 1) {
      setError('Choose a star rating to continue.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await services.submissions.feedback({ rating, suggestion: suggestion.trim(), dashboardConsent: sharePublicly, username })
      setSavedId(result.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'We could not save your feedback. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (savedId) {
    return (
      <div className="support-page support-feedback">
        <section className="support-success">
          <span className="support-success-icon"><Heart size={26} fill="currentColor" /></span>
          <span className="support-eyebrow">Feedback saved</span>
          <h1>Thanks for helping us grow.</h1>
          <p>{config.mock ? 'Your rating and suggestion were saved in this browser’s demo workspace.' : 'Your rating and suggestion were saved with your workspace.'} Your reference is <strong>{savedId.slice(0, 8)}</strong>.</p>
          <p className="support-success-note">{sharePublicly ? 'Your original suggestion and rating are now published in the dashboard carousel for workspace members.' : 'Your feedback remains private to the workspace reviewers.'}</p>
          <Link to="/">Back to your workspace <ArrowRight size={16} /></Link>
        </section>
      </div>
    )
  }

  return (
    <div className="support-page support-feedback">
      <div className="support-hero">
        <span className="support-hero-icon"><MessageSquareText size={22} /></span>
        <PageHeader title="Help us make your next post even better." description="A quick rating and a note from you help us shape a more helpful content workspace." />
        <span className="support-sparkle support-sparkle-one" aria-hidden="true">✦</span>
        <span className="support-sparkle support-sparkle-two" aria-hidden="true">✧</span>
      </div>

      <form className="feedback-form" onSubmit={(event) => void submit(event)}>
        <fieldset className="rating-fieldset" disabled={busy}>
          <legend>How has your experience been?</legend>
          <div className="rating-row" role="radiogroup" aria-label="Rate your experience from 1 to 5 stars">
            {ratings.map((item) => (
              <label className={'rating-choice' + (rating >= item.value ? ' is-lit' : '')} key={item.value}>
                <input
                  type="radio"
                  name="rating"
                  value={item.value}
                  checked={rating === item.value}
                  required
                  aria-invalid={!!error && rating === 0}
                  onChange={() => { setRating(item.value); setError('') }}
                  aria-label={`${item.value} out of 5 stars: ${item.label}`}
                />
                <Star size={29} fill={rating >= item.value ? 'currentColor' : 'none'} aria-hidden="true" />
              </label>
            ))}
          </div>
          <div className="rating-caption" aria-live="polite">
            <span>{selected?.label ?? 'Choose the stars that feel right'}</span>
            {selected && <small>{selected.detail}</small>}
          </div>
        </fieldset>

        <label className="support-field">
          <span>What’s one thing we could improve?</span>
          <textarea
            required
            minLength={5}
            maxLength={2000}
            rows={5}
            value={suggestion}
            onChange={(event) => { setSuggestion(event.target.value); setError('') }}
            placeholder="A small detail, a new idea, or something that made your day easier…"
          />
          <small>5 to 2,000 characters. Please leave out passwords and private account details.</small>
        </label>

        <label className="feedback-share-choice">
          <input
            type="checkbox"
            checked={sharePublicly}
            onChange={(event) => setSharePublicly(event.target.checked)}
          />
          <span>
            <strong>Publish my words on the dashboard</strong>
            <small>If selected, your exact suggestion, star rating, profile name, and posting date will appear on the Home page for workspace members. Leave out details you do not want displayed.</small>
          </span>
        </label>

        {error && <p className="support-error" role="alert">{error}</p>}
        <div className="support-submit-row">
          <p>{config.mock ? 'In the demo, your note stays in this browser.' : 'Your note is saved with your workspace after you submit.'}</p>
          <Button type="submit" disabled={busy}>
            <Send size={16} /> {busy ? 'Saving feedback…' : 'Share feedback'}
          </Button>
        </div>
      </form>
    </div>
  )
}
