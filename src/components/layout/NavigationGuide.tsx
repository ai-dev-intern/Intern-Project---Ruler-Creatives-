import { useEffect, useState } from 'react'
import { Compass, Pause, Play, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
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
  const [playing, setPlaying] = useState(open)
  const [step, setStep] = useState(0)
  const group = menu[step - 1]
  const last = step === menu.length
  useEffect(() => {
    if (open && userId) localStorage.removeItem(guideKey(userId))
  }, [open, userId])
  useEffect(() => {
    if (!open || !playing || last) return
    const timer = window.setTimeout(() => setStep(step + 1), 15000)
    return () => window.clearTimeout(timer)
  }, [open, playing, last, step])
  function move(next: number) {
    setPlaying(false)
    setStep(next)
  }
  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        title="Navigation guide"
        aria-label="Navigation guide"
        onClick={() => {
          move(0)
          setOpen(true)
        }}
      >
        <Compass size={19} />
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Navigation guide"
        description="Use the sidebar or open the menu on smaller screens."
      >
        <div className="guide">
          <progress aria-label="Guide progress" value={step + 1} max={menu.length + 1} />
          <div aria-live="polite" aria-atomic="true">
            <h3>
              {step + 1} of {menu.length + 1} · {group?.name ?? 'Find your way around'}
            </h3>
            {group ? (
              group.items.map(({ path, label, icon: Icon }) => (
                <p key={path}>
                  <Icon size={17} />
                  <span>
                    <strong>{label}</strong> {hints[path]}
                  </span>
                </p>
              ))
            ) : (
              <>
                <p>
                  <span>
                    <strong>Top bar</strong> Search with Ctrl or ⌘ + K. Use the bell to check
                    scheduled posts, switch themes with the moon or sun, or select + to start a
                    post.
                  </span>
                </p>
                <p>
                  <span>
                    <strong>Profile</strong> Select your name at the bottom of the sidebar to open
                    settings. Look for Sign out near the bottom right.
                  </span>
                </p>
                <p>
                  <Compass size={17} />
                  <span>Use the compass in the top bar to replay this guide anytime.</span>
                </p>
              </>
            )}
          </div>
          <div className="guide-controls">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Skip
            </Button>
            {!last && (
              <Button
                size="sm"
                variant="outline"
                aria-label={playing ? 'Pause guide' : 'Play guide'}
                title={playing ? 'Pause guide' : 'Play guide'}
                onClick={() => setPlaying(!playing)}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </Button>
            )}
            <Button size="sm" disabled={!step} variant="outline" onClick={() => move(step - 1)}>
              Back
            </Button>
            <Button size="sm" onClick={() => (last ? setOpen(false) : move(step + 1))}>
              {last ? 'Finish' : 'Next'}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  )
}
