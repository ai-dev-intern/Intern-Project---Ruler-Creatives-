import type { SavedPoster } from './poster'

export const platforms = ['linkedin', 'reddit', 'blog'] as const
export type Platform = (typeof platforms)[number]
export type Settings = {
  tone: string
  audience: string
  length: string
  language: string
  style: string
  purpose: string
}
export type Version = {
  title: string
  body: string
  hook: string
  tags: string
  cta: string
  accountId: string
  community: string
  postType: 'text' | 'link'
  link: string
  flair: string
  destination: string
  slug: string
  intro: string
  headings: string
  seoTitle: string
  description: string
  category: string
  media: string
  mediaName: string
  posterAsset?: string
}
export type BusinessPlatform = 'facebook' | 'instagram' | 'youtube-shorts'
export type BusinessPost = {
  title: string
  body: string
  scheduledFor?: string
  posterAsset?: string
  media?: string
  mediaName?: string
}
export type BusinessDraft = {
  selected: BusinessPlatform[]
  posts: Partial<Record<BusinessPlatform, BusinessPost>>
}
export type Draft = {
  poster?: SavedPoster
  business?: BusinessDraft
  id: string
  idea: string
  selected: Platform[]
  versions: Record<Platform, Version>
  settings: Record<Platform, Settings>
  updatedAt: string
}
export type Account = {
  id: string
  platform: Platform
  name: string
  detail: string
  connected: boolean
}
export type Status = 'Published' | 'Scheduled' | 'Failed' | 'Cancelled' | 'Uncertain'
export type Publication = {
  id: string
  platform: Platform
  title: string
  status: Status
  date: string
  accountId: string
  version?: Version
  linkedinLimit?: number
  scheduledFor?: string
  error?: string
  engagement: number
  simulated?: boolean
}
export type PostTask = {
  id: string
  text: string
  notes?: string
  dueDate?: string
  category?: IdeaCategory
  completed: boolean
}
export type IdeaCategory =
  'Tips & learning' | 'Behind the scenes' | 'Product updates' | 'Community' | 'Other'
export type Readiness = {
  score: number
  checks: { label: string; detail: string; ok: boolean; blocking?: boolean }[]
  assessment: string[]
}
export type Analytics = { history: Publication[]; draftCount: number; connectedCount: number }
export const emptyVersion: Version = {
  title: '',
  body: '',
  hook: '',
  tags: '',
  cta: '',
  accountId: '',
  community: 'r/SideProject',
  postType: 'text',
  link: '',
  flair: 'Discussion',
  destination: 'WordPress',
  slug: '',
  intro: '',
  headings: '',
  seoTitle: '',
  description: '',
  category: '',
  media: '',
  mediaName: '',
}
export const defaultSettings: Settings = {
  tone: 'Professional',
  audience: '',
  length: 'Medium',
  language: 'English',
  style: 'Storytelling',
  purpose: 'Share a lesson',
}
export function createDraft(idea = '', contentDefaults: Partial<Settings> = {}): Draft {
  return {
    id: crypto.randomUUID(),
    idea,
    selected: [],
    versions: {
      linkedin: { ...emptyVersion },
      reddit: { ...emptyVersion },
      blog: { ...emptyVersion },
    },
    settings: {
      linkedin: { ...defaultSettings, ...contentDefaults },
      reddit: {
        ...defaultSettings,
        tone: 'Conversational',
        purpose: 'Start a discussion',
        ...contentDefaults,
      },
      blog: {
        ...defaultSettings,
        tone: 'Educational',
        style: 'Structured',
        purpose: 'Explain a topic',
        ...contentDefaults,
      },
    },
    updatedAt: new Date().toISOString(),
  }
}
