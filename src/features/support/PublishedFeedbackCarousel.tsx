import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, Star } from 'lucide-react'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'

const rotationInterval = 5500

export default function PublishedFeedbackCarousel() {
  const resource = useResource(services.submissions.published)
  const slides = useMemo(
    () => [...(resource.data ?? [])].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
    [resource.data],
  )
  const sectionRef = useRef<HTMLElement>(null)
  const [active, setActive] = useState(0)
  const [inView, setInView] = useState(false)
  const [paused, setPaused] = useState(false)
  const [focused, setFocused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [pageVisible, setPageVisible] = useState(true)

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.25 },
    )
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(preference.matches)
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const update = () => setPageVisible(document.visibilityState === 'visible')
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])

  useEffect(() => {
    if (slides.length < 2 || !inView || paused || focused || reducedMotion || !pageVisible)
      return
    const timer = window.setInterval(
      () => setActive((current) => (current + 1) % slides.length),
      rotationInterval,
    )
    return () => window.clearInterval(timer)
  }, [focused, inView, pageVisible, paused, reducedMotion, slides.length])
  if (!slides.length) return null
  const index = active % slides.length
  const slide = slides[index]
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
    new Date(slide.publishedAt),
  )

  return (
    <section
      className="dashboard-feedback"
      aria-labelledby="dashboard-feedback-title"
      ref={sectionRef}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false)
      }}
    >
      <div className="dashboard-feedback-head">
        <div>
          <span className="dashboard-feedback-eyebrow">From the community</span>
          <h2 id="dashboard-feedback-title">Words from real users</h2>
          <p>Original feedback shared by users who choose to publish it.</p>
        </div>
        {slides.length > 1 && (
          <div className="dashboard-feedback-controls">
            {reducedMotion ? (
              <>
                <button type="button" aria-label="Previous review" onClick={() => setActive((value) => (value - 1 + slides.length) % slides.length)}>
                  <ChevronLeft size={17} />
                </button>
                <button type="button" aria-label="Next review" onClick={() => setActive((value) => (value + 1) % slides.length)}>
                  <ChevronRight size={17} />
                </button>
              </>
            ) : (
              <button
                className="dashboard-feedback-toggle"
                type="button"
                aria-label={paused ? 'Play review slideshow' : 'Pause review slideshow'}
                title={paused ? 'Play reviews' : 'Pause reviews'}
                onClick={() => setPaused((value) => !value)}
              >
                {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} />}
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className={'dashboard-feedback-slide' + (reducedMotion ? ' reduced-motion' : '')}
        key={slide.id}
        aria-live="off"
      >
        <div className="dashboard-feedback-score" aria-label={`${slide.rating} out of 5 stars`}>
          <div className="dashboard-feedback-stars" aria-hidden="true">
            {Array.from({ length: 5 }, (_, star) => (
              <Star size={12} fill={star < slide.rating ? 'currentColor' : 'none'} key={star} />
            ))}
          </div>
          <strong>{slide.rating.toFixed(1)}</strong>
        </div>
        <div className="dashboard-feedback-copy">
          <blockquote className="dashboard-feedback-quote">“{slide.description}”</blockquote>
          <div className="dashboard-feedback-meta">
            <span>{slide.username || 'Community member'}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={slide.publishedAt}>{date}</time>
          </div>
        </div>
      </div>

      {slides.length > 1 && (
        <div className="dashboard-feedback-progress" aria-hidden="true">
          {slides.map((item, itemIndex) => (
            <span className={itemIndex === index ? 'is-active' : ''} key={item.id} />
          ))}
        </div>
      )}
    </section>
  )
}
