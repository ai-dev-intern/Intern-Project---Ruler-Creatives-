import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Compass, Pause, Play, Sparkles, X, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { createPortal } from 'react-dom'
import { guideKey } from '@/services/auth'
import './guide.css'

const hints: Record<string, string> = {
  '/': 'See recent activity and pick up where you left off.',
  '/create': 'Write a post and choose where to publish it.',
  '/studio': 'Develop ideas and generate content.',
  '/drafts': 'Reopen saved posts to finish editing.',
  '/calendar': 'Review upcoming posts by date.',
  '/history': 'Check publishing results and spot failures.',
  '/integrations': 'Connect the accounts you want to publish to.',
  '/to-do': 'Browse saved ideas, organize them by category, and start a draft.',
  '/analytics': 'Review publishing activity across platforms.',
  '/settings': 'Edit your profile and workspace preferences.',
  '/developer': 'Inspect and configure development features.',
  '/about-us': 'Learn about ContentStudio.',
  '/contact-us': 'Find ways to reach the team.',
  '/feedback': 'Share your experience and suggest improvements.',
  '/complaint': 'Report a problem to the team.',
  '/feedback-inbox': 'Review feedback and complaints.',
  '/help': 'Look up common questions and shortcuts.',
  '/terms-and-conditions': 'Review the rules for using the service.',
  '/privacy-policy': 'See how your data is handled.',
}

type Group = { name: string; items: { path: string; label: string; icon: LucideIcon }[] }

export function NavigationGuide({ userId, menu }: { userId?: string; menu: Group[] }) {
  const [open, setOpen] = useState(() => {
    if (!userId) return false
    try {
      return localStorage.getItem(guideKey(userId)) === 'pending'
    } catch {
      return false
    }
  })
  useEffect(() => {
    if (!open || !userId) return
    try {
      localStorage.removeItem(guideKey(userId))
    } catch {
      // The guide still works when storage is unavailable.
    }
  }, [open, userId])
  const [autoplay, setAutoplay] = useState(open)
  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        title="Navigation guide"
        aria-label="Navigation guide"
        onClick={() => {
          setAutoplay(false)
          setOpen(true)
        }}
      >
        <Compass size={19} />
      </Button>
      {open &&
        createPortal(
          <Tour menu={menu} autoplay={autoplay} close={() => setOpen(false)} />,
          document.body,
        )}
    </>
  )
}

type Step = { selector: string; title: string; text?: string; items?: Group['items'] }
const welcome: Step = {
  selector: '',
  title: 'Welcome to ContentStudio!',
  text: 'Plan, create, and publish your posts in one place. Follow the spotlight for a quick tour of your workspace.',
}
const search: Step = {
  selector: '.search-button',
  title: 'Search workspace',
  text: 'Find a page by name. Press Ctrl or ? + K to open search.',
}
function getSteps(menu: Group[]) {
  const steps: Step[] = [search]
  function add(selector: string, title: string, text?: string, items?: Group['items']) {
    if (document.querySelector(selector)) steps.push({ selector, title, text, items })
  }
  add(
    '.dashboard .metrics-grid',
    'Workspace overview',
    'Select a metric to see the details behind it.',
  )
  add('.dashboard .home-actions', 'Quick actions', 'Jump straight to a common task.')
  add(
    '[data-guide="publishing"]',
    'Publishing Activity & Platform Distribution',
    'Compare posting activity over time and see how your posts are split across platforms.',
  )
  add(
    '[data-guide="performance"]',
    'Performance & Goals',
    'Check publishing activity and track progress toward your goals.',
  )
  add(
    '.help-toggle',
    'ContentStudio Help',
    'Select this icon to ask a question or find help with creating, scheduling, and publishing posts.',
  )
  for (const { name, items } of menu) {
    const selector = '[data-guide-group="' + name + '"]'
    if (name === 'Preferences') {
      for (const { path, label } of items)
        add('.sidebar-nav a[aria-label="' + label + '"]', label, hints[path])
    } else if (name === 'Information') {
      add(
        selector,
        name,
        'Learn about ContentStudio, find help and policies, contact the team, or submit and review feedback and complaints.',
      )
    } else add(selector, name, undefined, items)
  }
  add('.sign-out-button', 'Sign out', 'End your session here when you finish.')
  return steps
}

function Tour({ menu, autoplay, close }: { menu: Group[]; autoplay: boolean; close: () => void }) {
  const initialMenu = useRef(menu)
  const [steps, setSteps] = useState<Step[]>([search])
  const [step, setStep] = useState(-1)
  const opening = step === -1
  const [playing, setPlaying] = useState(autoplay)
  const dialog = useRef<HTMLDialogElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const { selector, title, text, items } = opening ? welcome : steps[step]
  const last = step > 0 && step === steps.length - 1
  function move(next: number) {
    setPlaying(false)
    if (step === 0) setSteps(getSteps(menu))
    setStep(next)
  }
  useLayoutEffect(() => {
    const modal = dialog.current!
    const sidebar = document.querySelector('.sidebar')!
    const scroll = sidebar.scrollTop
    const content = document.querySelector('.application-content')!
    const contentY = content.scrollTop
    const y = window.scrollY
    const frame = requestAnimationFrame(() => setSteps(getSteps(initialMenu.current)))
    modal.showModal()
    return () => {
      cancelAnimationFrame(frame)
      modal.close()
      sidebar.scrollTop = scroll
      content.scrollTop = contentY
      window.scrollTo({ top: y, behavior: 'instant' })
    }
  }, [])
  useEffect(() => {
    if (!playing || last) return
    const timer = setTimeout(
      () => {
        if (step === 0) setSteps(getSteps(menu))
        setStep(step + 1)
      },
      items ? 15000 : 6500,
    )
    return () => clearTimeout(timer)
  }, [playing, last, step, menu, items])
  useLayoutEffect(() => {
    const target = selector ? document.querySelector(selector) : null
    const box = card.current!
    const focus = ring.current!
    const sidebar = target?.closest('.sidebar')
    const modal = dialog.current!
    const wasSidebar = modal.hasAttribute('data-sidebar')
    modal.toggleAttribute('data-sidebar', !!sidebar)
    sidebar?.classList.add('guide-visible')
    function place() {
      const w = window.innerWidth,
        h = window.innerHeight
      const cw = box.offsetWidth,
        ch = box.offsetHeight
      let x = (w - cw) / 2,
        y = (h - ch) / 2
      let side = 'center'
      focus.hidden = !target
      if (target) {
        const r = target.getBoundingClientRect()
        const midX = r.left + r.width / 2,
          midY = r.top + r.height / 2
        Object.assign(focus.style, {
          left: r.left - 4 + 'px',
          top: r.top - 4 + 'px',
          width: r.width + 8 + 'px',
          height: r.height + 8 + 'px',
        })
        if (r.right + cw + 32 < w) {
          side = 'right'
          x = r.right + 20
          y = midY - ch / 2
        } else if (r.left > cw + 32) {
          side = 'left'
          x = r.left - cw - 20
          y = midY - ch / 2
        } else {
          const below = h - r.bottom >= ch + 32 || h - r.bottom > r.top
          side = below ? 'below' : 'above'
          y = below ? r.bottom + 20 : r.top - ch - 20
          x = midX - cw / 2
        }
        x = Math.max(10, Math.min(x, w - cw - 10))
        y = Math.max(10, Math.min(y, h - ch - 10))
        box.style.setProperty('--tip-x', Math.max(16, Math.min(cw - 16, midX - x)) + 'px')
        box.style.setProperty('--tip-y', Math.max(16, Math.min(ch - 16, midY - y)) + 'px')
      }
      box.dataset.side = side
      Object.assign(box.style, { left: x + 'px', top: y + 'px' })
    }
    if (sidebar && target) {
      // Move the spotlight between visible links without repositioning the menu.
      const pane = sidebar.getBoundingClientRect()
      const rect = target.getBoundingClientRect()
      const above = rect.top - pane.top - 8
      const below = rect.bottom - pane.bottom + 8
      const delta = target.matches('[data-guide-group="Information"]')
        ? sidebar.scrollHeight - sidebar.clientHeight - sidebar.scrollTop
        : Math.min(0, above) || Math.max(0, below)
      focus.toggleAttribute('data-track', !wasSidebar || delta !== 0)
      if (delta) {
        sidebar.scrollBy({
          top: delta,
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        })
      }
    } else if (selector !== '.help-toggle') {
      target?.scrollIntoView({
        block: 'center',
        behavior: 'instant',
      })
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(box)
    if (target) observer.observe(target)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      sidebar?.classList.remove('guide-visible')
    }
  }, [selector])
  return (
    <dialog
      ref={dialog}
      className="guide"
      role="dialog"
      aria-label="Navigation guide"
      onCancel={close}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' && !opening) move(step - 1)
        if (event.key === 'ArrowRight' && !last) move(step + 1)
      }}
    >
      <div className="guide-ring" ref={ring} />
      <div className="guide-card" data-welcome={opening || undefined} ref={card}>
        <Button size="icon" variant="ghost" aria-label="Skip guide" onClick={close}>
          <X size={16} />
        </Button>
        <div aria-live="polite">
          {opening && (
            <span className="brand-mark" aria-hidden="true">
              <Sparkles size={34} fill="currentColor" strokeWidth={1.4} />
            </span>
          )}
          <h3>{title}</h3>
          {text && <p>{text}</p>}
          {items && (
            <ul className="guide-items">
              {items.map(({ path, label }) => (
                <li key={path}>
                  <strong>{label}</strong> {hints[path]}
                </li>
              ))}
            </ul>
          )}
        </div>
        {!opening && <progress value={step + 1} max={steps.length} aria-label="Guide progress" />}
        <div className="guide-controls">
          {opening ? (
            <Button size="sm" variant="ghost" onClick={close}>
              Skip tour
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => move(step - 1)}>
                Back
              </Button>
              <span>
                {step + 1} / {steps.length}
              </span>
            </>
          )}
          {!last && (
            <Button
              size="icon"
              variant="ghost"
              aria-label={playing ? 'Pause guide' : 'Play guide'}
              onClick={() => setPlaying(!playing)}
            >
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </Button>
          )}
          <Button size="sm" onClick={() => (last ? close() : move(step + 1))}>
            {opening ? 'Start tour' : last ? 'Finish' : 'Next'}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
