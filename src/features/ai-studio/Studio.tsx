import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowLeft, ArrowRight, Sparkles } from 'lucide-react'
import { Card, CardHead, Empty, Field, PageHeader, PlatformIcon } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { config } from '@/app/config'
import { useAuth } from '@/app/AuthContext'
import { platformInfo } from '@/constants/platforms'
import { useDeveloper } from '@/stores/developer'
import { useWorkspace } from '@/stores/workspace'
import { notify, notifyError } from '@/stores/notifications'
import { services } from '@/services'
import { createDraft, platforms } from '@/types/content'
import BusinessStudio from './BusinessStudio'
import PostTasks from '@/features/post-tasks/PostTasks'

const questions = [
  [
    'accomplishment',
    'What did you accomplish?',
    'Describe an accomplishment or outcome you want to share.',
  ],
  [
    'experience',
    'What were you working on?',
    'Explain the project, your role, and the relevant context.',
  ],
  [
    'problem',
    'What problem did you solve?',
    'Describe the need or constraint that prompted the work.',
  ],
  [
    'technologies',
    'Which technologies did you use?',
    'Name the tools or techniques you actually used.',
  ],
  ['challenges', 'What challenges did you face?', 'Describe a concrete obstacle or trade-off.'],
  [
    'lessons',
    'What did you learn?',
    'Share an insight, change in approach, or follow-up you would try.',
  ],
  ['audience', 'Who is this for?', 'Describe the people who would benefit from your experience.'],
] as const

export default function Studio() {
  const { session } = useAuth()
  return session?.workspaceRole === 'business' ? <BusinessStudio /> : <DeveloperStudio />
}

function DeveloperStudio() {
  const [studioSection, setStudioSection] = useState<'interview' | 'ideas' | 'todo'>('interview')
  const workspace = useWorkspace()
  const interviewEnabled = useDeveloper((state) => state.flags.interview)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [invalidStep, setInvalidStep] = useState<number>()
  const [draft, setDraft] = useState(() => {
    const preferred = platforms.filter((platform) => workspace.preferredPlatforms.includes(platform))
    return {
      ...createDraft('', workspace.contentDefaults),
      selected: preferred.length ? preferred : [...platforms],
    }
  })
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const [key, title, hint] = questions[step]
  const showAnswerError = invalidStep === step && !answers[key]?.trim()

  function advanceInterview() {
    const firstUnanswered = questions
      .slice(0, step + 1)
      .findIndex(([questionKey]) => !answers[questionKey]?.trim())
    if (firstUnanswered !== -1) {
      setInvalidStep(firstUnanswered)
      setStep(firstUnanswered)
      return
    }

    setInvalidStep(undefined)
    if (step < questions.length - 1) {
      setStep(step + 1)
    } else {
      void generate()
    }
  }

  async function generate() {
    const facts = Object.fromEntries(
      questions
        .filter(([questionKey]) => questionKey !== 'audience')
        .map(([questionKey]) => [questionKey, answers[questionKey].trim()]),
    )
    const idea = Object.values(facts).join('\n')
    if (!draft.selected.length || busy) return
    setBusy(true)
    try {
      const requestDraft = { ...draft, idea }
      for (const platform of platforms)
        requestDraft.settings = {
          ...requestDraft.settings,
          [platform]: { ...requestDraft.settings[platform], audience: answers.audience.trim() },
        }
      const versions = await services.ai.generate({
        idea,
        targets: draft.selected,
        draft: requestDraft,
        revision: 0,
        interview: facts,
      })
      const saved = await services.drafts.save({
        ...requestDraft,
        versions: { ...requestDraft.versions, ...versions },
        updatedAt: new Date().toISOString(),
      })
      notify('Drafts are ready for review.')
      void navigate('/create?draft=' + saved.id)
    } catch (error) {
      notifyError(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flow">
      <PageHeader
        title="Smart Content Studio"
        description={
          config.mock
            ? 'Use mock generation to turn your experience into platform-specific drafts.'
            : 'Turn your experience into platform-specific drafts.'
        }
      />
      <div className="studio-slide-controls" role="group" aria-label="Smart Studio sections">
        {([['interview', 'Interview-to-Post'], ['ideas', 'Idea Bank'], ['todo', 'To do']] as const).map(([id, label]) => (
          <Button key={id} variant={studioSection === id ? 'default' : 'outline'} aria-pressed={studioSection === id} onClick={() => setStudioSection(id)}>{label}</Button>
        ))}
      </div>
      {studioSection === 'interview' && (!interviewEnabled ? (
        <Card>
          <Empty
            title="Interview-to-Post is disabled"
            description="Enable Interview-to-Post in Developer Tools to continue."
            route="/developer"
            action="Developer Tools"
          />
        </Card>
      ) : (
        <div className="dashboard-charts studio-grid">
          <Card>
            <CardHead
              title="Interview-to-Post"
              description="Answer all seven questions to generate your drafts."
            />
            <div className="form-stack">
              <progress value={step + 1} max={questions.length} aria-label="Interview progress" />
              <div className="muted">
                Question {step + 1} of {questions.length}
              </div>
              <Field label={title} hint={hint}>
                <textarea
                  key={key}
                  rows={5}
                  value={answers[key] || ''}
                  onChange={(event) => setAnswers({ ...answers, [key]: event.target.value })}
                  disabled={busy}
                  required
                  aria-invalid={showAnswerError}
                  aria-describedby={showAnswerError ? 'interview-answer-error' : undefined}
                />
              </Field>
              {showAnswerError && (
                <small className="text-danger" id="interview-answer-error" role="alert">
                  Field cannot be empty.
                </small>
              )}
              <div className="actions">
                <Button
                  variant="outline"
                  disabled={step === 0 || busy}
                  onClick={() => setStep(step - 1)}
                >
                  <ArrowLeft size={16} /> Back
                </Button>
                {step < questions.length - 1 ? (
                  <Button onClick={advanceInterview} disabled={busy}>
                    Next question <ArrowRight size={16} />
                  </Button>
                ) : (
                  <Button onClick={advanceInterview} disabled={!draft.selected.length || busy}>
                    <Sparkles size={16} />
                    {busy ? 'Generating…' : 'Generate from interview'}
                  </Button>
                )}
              </div>
            </div>
          </Card>
          <Card>
            <CardHead title="Target platforms" description="Choose which versions to create." />
            <fieldset className="platform-selects" disabled={busy}>
              {platforms.map((platform) => (
                <label className="platform-option" key={platform}>
                  <PlatformIcon platform={platform} />
                  <span>
                    <strong>{platformInfo[platform].label}</strong>
                    <small>{platformInfo[platform].description}</small>
                  </span>
                  <input
                    type="checkbox"
                    checked={draft.selected.includes(platform)}
                    aria-label={platformInfo[platform].label}
                    onChange={(event) => {
                      const selected = event.target.checked
                        ? [...draft.selected, platform]
                        : draft.selected.filter((item) => item !== platform)
                      setDraft({ ...draft, selected })
                    }}
                  />
                </label>
              ))}
            </fieldset>
            <p className="muted studio-note">
              {config.mock ? 'Mock generation uses your input and templates. ' : ''}Review and edit
              each version in the composer.
            </p>
          </Card>
        </div>
      ))}
      {studioSection === 'ideas' && <section aria-label="Idea Bank" className="studio-idea-bank">
        <PageHeader
          title="Idea Bank"
          description="Keep promising topics close, then work through your next post ideas."
        >
          <Button variant="outline" onClick={() => void navigate('/to-do?new=1')}>
            Save an idea <ArrowRight size={16} />
          </Button>
        </PageHeader>
        <Button variant="outline" onClick={() => void navigate('/to-do?new=1')}>Save an idea <ArrowRight size={16} /></Button>
      </section>}
      {studioSection === 'todo' && <PostTasks embedded />}
    </div>
  )
}
