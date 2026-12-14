import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Star } from 'lucide-react'
import { useResource } from '@/hooks/useResource'
import { services } from '@/services'

export default function PublishedFeedbackCarousel() {
  const resource = useResource(services.submissions.published)
  const slides = useMemo(() => [...(resource.data ?? [])], [resource.data])
  const [active, setActive] = useState(0)
  useEffect(() => {
    if (slides.length < 2) return
    const timer = window.setInterval(() => {
      slides.sort(() => Math.random() - 0.5)
      setActive(0)
    }, 7000)
    return () => window.clearInterval(timer)
  }, [slides])
  if (!slides.length) return null
  const index = active % slides.length
  const slide = slides[index]

  return (
    <section className="dashboard-feedback" aria-labelledby="dashboard-feedback-title">
      <div className="dashboard-feedback-head">
        <div>
          <span className="dashboard-feedback-eyebrow">From the community</span>
          <h2 id="dashboard-feedback-title">Words from real users</h2>
          <p>Original feedback shared by users who choose to publish it.</p>
        </div>
        {slides.length > 1 && (
          <div className="dashboard-feedback-controls">
            <button type="button" aria-label="Previous published feedback" onClick={() => setActive((value) => (value - 1 + slides.length) % slides.length)}>
              <ChevronLeft size={17} />
            </button>
            <button type="button" aria-label="Next published feedback" onClick={() => setActive((value) => (value + 1) % slides.length)}>
              <ChevronRight size={17} />
            </button>
          </div>
        )}
      </div>

      <div className="dashboard-feedback-slide" aria-live="polite" aria-atomic="true">
        <div className="dashboard-feedback-score" aria-label={`${slide.rating} out of 5 stars`}>
          <div className="dashboard-feedback-stars" aria-hidden="true">
            {Array.from({ length: slide.rating }, (_, star) => <Star size={12} fill="currentColor" key={star} />)}
          </div>
          <strong>{slide.rating}.0</strong>
        </div>
        <div>
          <blockquote className="dashboard-feedback-quote">“{slide.description}”</blockquote>
          <div className="dashboard-feedback-meta">
            <span>Shared by a ContentStudio user</span>
            <span aria-hidden="true">·</span>
            <time dateTime={slide.publishedAt}>{new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(slide.publishedAt))}</time>
          </div>
        </div>
      </div>

      {slides.length > 1 && (
        <div className="dashboard-feedback-dots" role="group" aria-label="Choose a feedback slide">
          {slides.map((item, itemIndex) => (
            <button
              type="button"
              key={item.id}
              aria-label={`Show feedback ${itemIndex + 1} of ${slides.length}`}
              aria-current={itemIndex === index}
              onClick={() => setActive(itemIndex)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
