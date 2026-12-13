import { useEffect, useId, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { Field } from '@/components/shared/ui'
import { Button } from '@/components/ui/button'
import { services } from '@/services'
import { descriptionField, descriptionTemplate } from '@/services/ai/description'
import type { DescriptionAction, WritingStyle } from '@/services/api/contracts'
import type { Draft, Platform } from '@/types/content'
import { useWorkspace } from '@/stores/workspace'

export function DescriptionControls({
  draft,
  platform,
  apply,
}: {
  draft: Draft
  platform: Platform
  apply: (description: string) => void
}) {
  const id = useId()
  const [action, setAction] = useState<DescriptionAction>('generate')
  const { descriptionStyle } = useWorkspace()
  const [style, setStyle] = useState<WritingStyle>(descriptionStyle)
  const [suggestion, setSuggestion] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const refining = action === 'refine'
  const empty = !draft.versions[platform][descriptionField(platform)].trim()

  // Keep the composer in sync if the saved preference changes while it is open.
  useEffect(() => setStyle(descriptionStyle), [descriptionStyle])

  async function request(template: boolean) {
    setError('')
    if (refining && empty && !template) {
      setError('Enter a description for the selected platform before refining it.')
      return
    }
    setBusy(!template)
    try {
      const input = { draft, platform, action, style }
      setSuggestion(
        template
          ? descriptionTemplate({ ...input, action: 'generate' })
          : (await services.ai.generateDescription(input)).description,
      )
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : 'Could not create a description. Please try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="description-controls" aria-label="Description controls">
      {platform === 'blog' && (
        <p className="muted">This suggestion fills the blog excerpt. Write or edit the post in the Article body field.</p>
      )}
      <div className="description-options">
        <fieldset disabled={busy}>
          <legend>Description action</legend>
          <div className="description-segments">
            {(['generate', 'refine'] as const).map((option) => (
              <label key={option}>
                <input
                  className="sr-only"
                  type="radio"
                  name={id + '-action'}
                  checked={action === option}
                  onChange={() => {
                    setAction(option)
                    setError('')
                  }}
                />
                <span>{option === 'generate' ? 'Generate' : 'Refine existing'}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Writing style</legend>
          <div className="description-segments">
            {(['normal', 'human'] as const).map((option) => (
              <label key={option}>
                <input
                  className="sr-only"
                  type="radio"
                  name={id + '-style'}
                  checked={style === option}
                  onChange={() => setStyle(option)}
                />
                <span>{option === 'normal' ? 'Normal' : 'Human'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      {refining && empty && !error && (
        <small className="muted">Enter a description below before refining it.</small>
      )}
      <div className="actions">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void request(false)}
        >
          <Sparkles size={15} /> {refining ? 'Refine Description' : 'Generate Description'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => void request(true)}
        >
          Use template
        </Button>
      </div>
      {busy && (
        <p className="muted" role="status">
          Preparing description suggestion…
        </p>
      )}
      {error && (
        <p className="text-danger" role="alert">
          {error}
        </p>
      )}
      {suggestion !== null && (
        <div className="description-suggestion">
          <Field label="Description suggestion">
            <textarea
              rows={3}
              value={suggestion}
              onChange={(event) => setSuggestion(event.target.value)}
            />
          </Field>
          <div className="actions">
            <Button
              type="button"
              size="sm"
              disabled={busy || !suggestion.trim()}
              onClick={() => {
                apply(suggestion.trim())
                setSuggestion(null)
              }}
            >
              Apply suggestion
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setSuggestion(null)}
            >
              Dismiss suggestion
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
