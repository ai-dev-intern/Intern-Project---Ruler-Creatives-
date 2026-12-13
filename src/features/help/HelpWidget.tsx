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
  useEffect(() => {
    if (state !== 'wave') return
    const timeout = window.setTimeout(onWaveEnd, 1250)
    return () => window.clearTimeout(timeout)
  }, [onWaveEnd, state])

  return (
    <svg
      className="help-mascot"
      data-state={state}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="mascot-shell-gradient" x1=".15" y1="0" x2=".85" y2="1">
          <stop offset="0" stopColor="#33373c" />
          <stop offset=".38" stopColor="#1c2024" />
          <stop offset="1" stopColor="#090b0e" />
        </linearGradient>
      </defs>
      <g className="mascot-head">
        <rect className="mascot-head-shadow" x="2.5" y="3.5" width="43" height="43" rx="10.5" />
        <rect className="mascot-head-shell" x="2" y="1.5" width="44" height="44" rx="10.5" />
        <path className="mascot-shell-glint" d="M7 5.5c2-2 4-2.5 8-2.5h18" />
        <rect className="mascot-visor" x="7" y="8" width="34" height="23" rx="8.5" />
        <rect className="mascot-visor-glint" x="8.5" y="9.5" width="31" height="20" rx="7.5" />
        <path className="mascot-expression" d="m15.5 14.5 7 4.2-7 4.2m17-8.4-7 4.2 7 4.2m-12.5 2.8h8" />
      </g>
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
