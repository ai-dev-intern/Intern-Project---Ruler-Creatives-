import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Compass, Pause, Play, X, type LucideIcon } from 'lucide-react'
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
  '/to-do': 'Track topics and tasks for upcoming posts.',
  '/analytics': 'Review engagement across published posts.',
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
  const [open, setOpen] = useState(
    () => !!userId && localStorage.getItem(guideKey(userId)) === 'pending',
  )
  useEffect(() => {
    if (open && userId) localStorage.removeItem(guideKey(userId))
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

const welcome = [
  {
    target: null as Element | null,
    title: 'Welcome to ContentStudio',
    text: 'Follow the spotlight to explore your workspace. Use Next or the arrow keys to move between controls.',
  },
]
function getSteps(menu: Group[]) {
  const steps = [...welcome]
  function add(selector: string, title: string, text: string) {
    const target = document.querySelector(selector)
    if (target) steps.push({ target, title, text })
  }
  add(
    '.search-button',
    'Search workspace',
    'Find a page by name. Press Ctrl or ⌘ + K to open search.',
  )
  add(
    '.top-actions [aria-label="Navigation guide"]',
    'Navigation guide',
    'Select this compass whenever you want to replay the tour.',
  )
  add('.top-actions [aria-label*="theme"]', 'Appearance', 'Switch between light and dark themes.')
  add('.top-create', 'New post', 'Start writing a post from any page.')
  add(
    '.dashboard .metrics-grid',
    'Workspace overview',
    'Select a metric to see the details behind it.',
  )
  add('.dashboard .home-actions', 'Quick actions', 'Jump straight to a common task.')
  document.querySelectorAll('.dashboard-charts .card').forEach((card) => {
    const title = card.querySelector('h2,h3')?.textContent
    if (title && card.parentElement) {
      steps.push({
        target: card,
        title,
        text: card.querySelector('p')?.textContent || 'Review this section of your dashboard.',
      })
    }
  })
  for (const { items } of menu)
    for (const { path, label } of items)
      add('.sidebar-nav a[aria-label="' + label + '"]', label, hints[path])
  add('.sidebar .profile', 'Profile', 'Select your name to open your account settings.')
  add('.sign-out-button', 'Sign out', 'End your session here when you’re done.')
  return steps
}

function Tour({ menu, autoplay, close }: { menu: Group[]; autoplay: boolean; close: () => void }) {
  const [steps, setSteps] = useState(welcome)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(autoplay)
  const dialog = useRef<HTMLDialogElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const { target, title, text } = steps[step]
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
    const y = window.scrollY
    modal.showModal()
    return () => {
      modal.close()
      sidebar.scrollTop = scroll
      window.scrollTo({ top: y, behavior: 'instant' })
    }
  }, [])
  useEffect(() => {
    if (!playing || last) return
    const timer = setTimeout(() => {
      if (step === 0) setSteps(getSteps(menu))
      setStep(step + 1)
    }, 6500)
    return () => clearTimeout(timer)
  }, [playing, last, step, menu])
  useLayoutEffect(() => {
    const box = card.current!
    const focus = ring.current!
    const sidebar = target?.closest('.sidebar')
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
    target?.scrollIntoView({ block: sidebar ? 'nearest' : 'center', behavior: 'instant' })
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
  }, [target])
  return (
    <dialog
      ref={dialog}
      className="guide"
      role="dialog"
      aria-label="Navigation guide"
      onCancel={close}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft' && step) move(step - 1)
        if (event.key === 'ArrowRight' && !last) move(step + 1)
      }}
    >
      <div className="guide-ring" ref={ring} />
      <div className="guide-card" ref={card}>
        <Button size="icon" variant="ghost" aria-label="Skip guide" onClick={close}>
          <X size={16} />
        </Button>
        <div aria-live="polite">
          <h3>{title}</h3>
          <p>{text}</p>
        </div>
        <progress value={step + 1} max={steps.length} aria-label="Guide progress" />
        <div className="guide-controls">
          <Button size="sm" variant="outline" disabled={!step} onClick={() => move(step - 1)}>
            Back
          </Button>
          <span>
            {step + 1} / {steps.length}
          </span>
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
            {last ? 'Finish' : 'Next'}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
