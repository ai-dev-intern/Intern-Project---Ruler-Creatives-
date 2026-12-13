import { useSyncExternalStore } from 'react'
import './GreetingVideo.css'

const motionPreference = '(prefers-reduced-motion: reduce)'

function subscribeToMotionPreference(onChange: () => void) {
  const media = window.matchMedia(motionPreference)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

function getMotionPreference() {
  return window.matchMedia(motionPreference).matches
}

export default function GreetingVideo({ file }: { file: string }) {
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, getMotionPreference)
  if (reducedMotion) return null

  return (
    <video
      className="greeting-video"
      autoPlay
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
    >
      <source src={import.meta.env.BASE_URL + file} type="video/mp4" />
    </video>
  )
}
