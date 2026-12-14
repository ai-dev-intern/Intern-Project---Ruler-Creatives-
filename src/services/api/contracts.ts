import type {
  Account,
  Analytics,
  Draft,
  Platform,
  Publication,
  Readiness,
  Version,
} from '@/types/content'

export type GenerateRequest = {
  idea: string
  targets: Platform[]
  draft: Draft
  revision: number
  interview?: Record<string, string>
}
export type PublishRequest = {
  draft: Draft
  approved: boolean
  linkedinLimit: number
  scheduledFor?: string
}
export type PublishResult = {
  publications: Publication[]
  savedAsDraft: boolean
}
interface ContentService {
  update(draft: Draft): Promise<Draft>
}
export type DescriptionAction = 'generate' | 'refine'
export type WritingStyle = 'normal' | 'human'
export type DescriptionRequest = {
  draft: Draft
  platform: Platform
  action?: DescriptionAction
  style?: WritingStyle
}
export type HelpMessage = { role: 'user' | 'assistant'; text: string }
export type FeedbackSubmission = { rating: number; suggestion: string; dashboardConsent: boolean; username?: string }
export type ComplaintIssue = 'Publishing' | 'Account access' | 'Content' | 'Other'
export type ComplaintSubmission = {
  issue: ComplaintIssue
  description: string
  contactName?: string
  contactEmail?: string
}
export type SupportSubmission = {
  id: string
  kind: 'feedback' | 'complaint'
  rating?: number
  issue?: ComplaintIssue
  description: string
  username?: string
  contactName?: string
  contactEmail?: string
  dashboardConsent?: boolean
  publishedAt?: string
  createdAt: string
}
export type PublishedFeedback = { id: string; rating: number; description: string; username: string; publishedAt: string }

export interface AIService {
  generate(input: GenerateRequest): Promise<Partial<Record<Platform, Version>>>
  generateDescription(input: DescriptionRequest): Promise<{ description: string }>
}
export interface HelpService {
  ask(message: string, history?: HelpMessage[]): Promise<{ answer: string }>
}
export interface SubmissionService {
  feedback(input: FeedbackSubmission): Promise<{ id: string }>
  complaint(input: ComplaintSubmission): Promise<{ id: string }>
  inbox(): Promise<{ canReview: boolean; submissions: SupportSubmission[] }>
  publishFeedback(id: string): Promise<void>
  unpublishFeedback(id: string): Promise<void>
  published(): Promise<PublishedFeedback[]>
}
export type WordPressSiteApproval = {
  hostname: string
  status: 'pending' | 'approved' | 'rejected' | 'revoked'
}
export type WordPressReviewDecision = Exclude<WordPressSiteApproval['status'], 'pending'>
export interface PlatformService {
  list(): Promise<Account[]>
  connect(id: string): Promise<Account>
  requestWordPressSite(siteUrl: string): Promise<WordPressSiteApproval & { siteUrl: string }>
  listWordPressReviews(): Promise<{ canReview: boolean; sites: WordPressSiteApproval[] }>
  reviewWordPressSite(site: WordPressSiteApproval, status: WordPressReviewDecision): Promise<WordPressSiteApproval>
  connectWordPress(input: {
    siteUrl: string
    username: string
    applicationPassword: string
  }): Promise<Account>
  disconnect(id: string): Promise<Account>
}
export interface PublishingService {
  approve(input: PublishRequest): Promise<void>
  publish(input: PublishRequest): Promise<PublishResult>
  history(): Promise<Publication[]>
  retry(id: string): Promise<Publication>
}
export interface SchedulingService {
  schedule(input: PublishRequest): Promise<Publication[]>
  cancel(id: string): Promise<Publication>
}
export interface DraftService {
  list(): Promise<Draft[]>
  save(draft: Draft): Promise<Draft>
  remove(id: string): Promise<void>
  duplicate(id: string): Promise<Draft>
}
export interface AnalyticsService {
  overview(): Promise<Analytics>
}
export interface ReadinessService {
  evaluate(
    platform: Platform,
    version: Version,
    limit: number,
    audience: string,
  ): Promise<Readiness>
}
export interface Services {
  content: ContentService
  ai: AIService
  help: HelpService
  submissions: SubmissionService
  platforms: PlatformService
  publishing: PublishingService
  scheduling: SchedulingService
  drafts: DraftService
  analytics: AnalyticsService
  readiness: ReadinessService
}
export class ServiceError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'REQUEST_FAILED',
  ) {
    super(message)
  }
}
