import { useState, type FormEvent } from 'react'
import { ArrowRight, CheckCircle2, Flag, HeartHandshake, LockKeyhole, Send } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { config } from '@/app/config'
import { services } from '@/services'
import type { ComplaintIssue } from '@/services/api/contracts'

const issueTypes: ComplaintIssue[] = ['Publishing', 'Account access', 'Content', 'Other']

export default function Complaint() {
  const [issue, setIssue] = useState<ComplaintIssue | ''>('')
  const [description, setDescription] = useState('')
  const [contactName, setContactName] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [savedId, setSavedId] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!issue) {
      setError('Choose the topic that best fits your concern.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await services.submissions.complaint({
        issue,
        description: description.trim(),
        contactName: contactName.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
      })
      setSavedId(result.id)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'We could not save your complaint. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (savedId) {
    return (
      <div className="support-page support-complaint">
        <section className="support-success complaint-success">
          <span className="support-success-icon"><CheckCircle2 size={28} /></span>
          <span className="support-eyebrow">Report saved</span>
          <h1>Thank you for telling us.</h1>
          <p>{config.mock ? 'Your report was saved in this browser’s demo workspace.' : 'Your report is saved with your workspace and available to workspace reviewers.'} Reference <strong>{savedId.slice(0, 8)}</strong>.</p>
          <p className="support-success-note">Any contact details you shared were included with your report.</p>
          <Link to="/">Back to your workspace <ArrowRight size={16} /></Link>
        </section>
      </div>
    )
  }

  return (
    <div className="support-page support-complaint">
      <div className="support-hero complaint-hero">
        <span className="support-hero-icon"><Flag size={22} /></span>
        <PageHeader title="We’re listening." description={config.mock ? 'Tell us what happened. In this demo, your report stays in this browser so you can try the full form.' : 'Tell us what happened. We’ll save your report with your workspace details so it’s ready for reviewers.'} />
      </div>

      <div className="complaint-layout">
        <form className="complaint-form" onSubmit={(event) => void submit(event)}>
          <label className="support-field">
            <span>What is this about?</span>
            <select required value={issue} onChange={(event) => { setIssue(event.target.value as ComplaintIssue | ''); setError('') }}>
              <option value="" disabled>Choose a topic</option>
              {issueTypes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>

          <label className="support-field">
            <span>Tell us what happened</span>
            <textarea
              required
              minLength={10}
              maxLength={5000}
              rows={7}
              value={description}
              onChange={(event) => { setDescription(event.target.value); setError('') }}
              placeholder="Share the details that will help us understand your concern."
            />
            <small>At least 10 characters. Please don’t include passwords or private account credentials.</small>
          </label>

          <label className="support-field">
            <span>Your name <em>Optional</em></span>
            <input
              type="text"
              maxLength={100}
              autoComplete="name"
              value={contactName}
              onChange={(event) => { setContactName(event.target.value); setError('') }}
              placeholder="How should we address you?"
            />
          </label>

          <label className="support-field">
            <span>Email address <em>Optional</em></span>
            <input
              type="email"
              maxLength={254}
              autoComplete="email"
              value={contactEmail}
              onChange={(event) => { setContactEmail(event.target.value); setError('') }}
              placeholder="you@example.com"
            />
            <small>Contact details are saved with your report for the workspace team.</small>
          </label>

          {error && <p className="support-error" role="alert">{error}</p>}
          <div className="complaint-submit-row">
            <Button type="submit" disabled={busy}>
              <Send size={16} /> {busy ? 'Saving report…' : 'Submit report'}
            </Button>
            <span><LockKeyhole size={14} /> Your report is linked to this workspace.</span>
          </div>
        </form>

        <aside className="complaint-next-steps">
          <span className="complaint-aside-icon"><HeartHandshake size={22} /></span>
          <h2>What happens next?</h2>
          <ol>
            <li><span>1</span><p>{config.mock ? 'Your report is saved in this browser’s demo workspace.' : 'Your report is saved to the workspace.'}</p></li>
            <li><span>2</span><p>{config.mock ? 'You can see this demo entry in the Feedback Inbox here.' : 'Workspace reviewers can see the topic and details you shared in Feedback Inbox.'}</p></li>
            <li><span>3</span><p>Your optional email stays with the report if the team needs to refer to it.</p></li>
          </ol>
          <p className="complaint-aside-note">After the save completes, you’ll see a confirmation and reference number.</p>
        </aside>
      </div>
    </div>
  )
}
