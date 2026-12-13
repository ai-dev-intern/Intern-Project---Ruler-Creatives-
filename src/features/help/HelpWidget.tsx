import { accountStorageScope } from '@/services/auth'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Send, X } from 'lucide-react'
import { Link } from 'react-router'
import { useAuth } from '@/app/AuthContext'
import { config } from '@/app/config'
import { Button } from '@/components/ui/button'
import { services } from '@/services'
import type { HelpMessage } from '@/services/api/contracts'

const greeting =
  'Hi! I can help you create descriptions, save drafts, or schedule a post. What would you like to do?'
const waveKey = 'contentstudio.help.waved'
const historyLimit = 40

function readHistory(key: string | null): HelpMessage[] {
  if (!key) return []
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(stored)) {
      return stored
        .filter(
          (turn) =>
            turn &&
            (turn.role === 'user' || turn.role === 'assistant') &&
            typeof turn.text === 'string' &&
            turn.text.trim() &&
            turn.text.length <= 500,
        )
        .slice(-historyLimit)
    }
  } catch {
    // The current chat still works when storage is unavailable.
  }
  return []
}

function saveHistory(key: string, messages: HelpMessage[]) {
  try {
    if (messages.length) localStorage.setItem(key, JSON.stringify(messages))
    else localStorage.removeItem(key)
  } catch {
    // Keep the conversation in memory for this visit.
  }
}

function firstVisit() {
  try {
    return !localStorage.getItem(waveKey)
  } catch {
    return false
  }
}

function Mascot({
  state,
  onWaveEnd,
}: {
  state: 'wave' | 'thinking' | 'idle' | 'open'
  onWaveEnd: () => void
}) {
  return (
    <svg
      className="help-mascot"
      data-state={state}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <ellipse className="spark-shadow" cx="24" cy="43" rx="12" ry="2.5" />
      <path
        className="spark-trail"
        d="M9 15 6.5 12m32.5 5 3-2"
        fill="none"
        strokeLinecap="round"
      />
      <path
        className="spark-body"
        d="M24 3c2.5 0 3.1 6.2 5.1 8.2s8.2 1.4 9.2 3.8-3.5 6.4-3.5 9.2 4.5 6.2 3.4 8.6-7.3 1.5-9.5 3.3S26 44 23.5 44s-3.7-6.1-5.8-7.8-8.4-.9-9.5-3.3 3.5-5.8 3.5-8.6-4.5-6.8-3.5-9.2 7.3-1.6 9.3-3.8S21.5 3 24 3Z"
      />
      <path className="spark-glint" d="m19 8-1.2 3.1L15 12l2.8 1 1.2 3 1-3 3-1-3-1.1L19 8Z" />
      <g className="spark-face">
        <ellipse className="spark-cheek" cx="16" cy="27" rx="2.4" ry="1.4" />
        <ellipse className="spark-cheek" cx="32" cy="27" rx="2.4" ry="1.4" />
        <ellipse className="spark-eye" cx="19" cy="23" rx="1.35" ry="2" />
        <ellipse className="spark-eye" cx="29" cy="23" rx="1.35" ry="2" />
        <path className="spark-smile" d="M21 28q3 3 6 0" />
      </g>
      <path
        className="spark-hand"
        d="M35 31q3-1 4 1l2 2q1 1 0 2t-2 0l-2-1q-2 2-4 0"
        onAnimationEnd={onWaveEnd}
      />
      <path className="spark-twinkle" d="m41 8 .8 2.2L44 11l-2.2.8L41 14l-.8-2.2L38 11l2.2-.8L41 8Z" />
    </svg>
  )
}

export default function HelpWidget() {
  const { session } = useAuth()
  const historyKey = session?.workspaceRole
    ? 'contentstudio.help.history.user.' + accountStorageScope(session)
    : config.mock
      ? 'contentstudio.help.history.demo'
      : null
  return <HelpConversation key={historyKey ?? 'visitor'} historyKey={historyKey} />
}

function HelpConversation({ historyKey }: { historyKey: string | null }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState(() => readHistory(historyKey))
  const [wave, setWave] = useState(firstVisit)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const messagesRef = useRef<HTMLDivElement>(null)
  const requestId = useRef(0)

  useEffect(() => {
    try {
      localStorage.setItem(waveKey, '1')
    } catch {
      // Storage is optional.
    }
    return () => {
      requestId.current = 0
    }
  }, [])

  useEffect(() => {
    if (open) (inputRef.current ?? closeRef.current)?.focus()
  }, [open])

  useEffect(() => {
    const log = messagesRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [busy, error, messages, open])

  function close() {
    setOpen(false)
    toggleRef.current?.focus()
  }

  function clear() {
    requestId.current++
    if (historyKey) saveHistory(historyKey, [])
    setMessages([])
    setInput('')
    setError('')
    setBusy(false)
    inputRef.current?.focus()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = input.trim()
    if (!historyKey || !message || busy) return
    const id = ++requestId.current
    setError('')
    setBusy(true)
    try {
      const { answer } = await services.help.ask(message, messages.slice(-4))
      if (requestId.current !== id) return
      const completed: HelpMessage[] = [
        ...messages,
        { role: 'user', text: message },
        { role: 'assistant', text: answer },
      ]
      const next = completed.slice(-historyLimit)
      setMessages(next)
      saveHistory(historyKey, next)
      setInput('')
    } catch (cause) {
      if (requestId.current === id)
        setError(
          cause instanceof Error
            ? cause.message
            : 'Help is temporarily unavailable. Please try again.',
        )
    } finally {
      if (requestId.current === id) setBusy(false)
    }
  }

  const state = busy ? 'thinking' : open ? 'open' : wave ? 'wave' : 'idle'
  return (
    <div
      className="help-widget"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }}
    >
      {open && (
        <section id="help-panel" className="help-panel" role="dialog" aria-labelledby="help-title">
          <header className="help-header">
            <h2 id="help-title">ContentStudio help</h2>
            {historyKey && (
              <Button
                variant="ghost"
                size="sm"
                disabled={!messages.length && !input && !busy}
                onClick={clear}
              >
                Clear chat
              </Button>
            )}
            <Button
              ref={closeRef}
              variant="ghost"
              size="sm"
              aria-label="Close help"
              onClick={close}
            >
              <X size={17} aria-hidden="true" />
              Close
            </Button>
          </header>
          <div
            ref={messagesRef}
            className="help-messages"
            role="log"
            aria-label="Conversation"
            tabIndex={0}
          >
            <p className="help-message help-assistant">{greeting}</p>
            {messages.map((message, index) => (
              <p className={'help-message help-' + message.role} key={index}>
                <span className="sr-only">{message.role === 'user' ? 'You: ' : 'Help: '}</span>
                {message.text}
              </p>
            ))}
            {busy && (
              <>
                <p className="help-message help-user">
                  <span className="sr-only">You: </span>
                  {input.trim()}
                </p>
                <p className="help-message help-assistant help-typing" role="status">
                  <span className="sr-only">Help is typing</span>
                  <span className="help-typing-dots" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </p>
              </>
            )}
            {error && (
              <p className="text-danger" role="alert">
                {error}
              </p>
            )}
          </div>
          {historyKey ? (
            <form className="help-form" onSubmit={(event) => void submit(event)}>
              <label className="sr-only" htmlFor="help-question">
                Ask a question
              </label>
              <input
                id="help-question"
                ref={inputRef}
                maxLength={500}
                value={input}
                readOnly={busy}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Ask a question…"
              />
              <Button
                type="submit"
                size="icon"
                aria-label="Send question"
                disabled={!input.trim() || busy}
              >
                <Send size={16} aria-hidden="true" />
              </Button>
            </form>
          ) : (
            <div className="help-form">
              <Button asChild size="sm">
                <Link to="/sign-in" onClick={close}>
                  Sign in to ask a question
                </Link>
              </Button>
            </div>
          )}
        </section>
      )}
      <Button
        ref={toggleRef}
        className="help-toggle"
        aria-label={open ? 'Minimize help' : 'Open help'}
        aria-expanded={open}
        aria-controls={open ? 'help-panel' : undefined}
        title={open ? 'Minimize help' : 'Open help'}
        onClick={() => {
          setWave(false)
          if (open) close()
          else setOpen(true)
        }}
      >
        <span className="help-companion-face" aria-hidden="true">
          <Mascot state={state} onWaveEnd={() => setWave(false)} />
        </span>
        <span className="help-speech-bubble" aria-hidden="true">
          <strong>Need Help?</strong>
          <span>Ask me!</span>
        </span>
      </Button>
    </div>
  )
}
