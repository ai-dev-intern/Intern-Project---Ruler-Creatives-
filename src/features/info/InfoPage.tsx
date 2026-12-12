import { Link, useLocation } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileCheck2,
  FileText,
  Lightbulb,
  Mail,
  MessageCircle,
  PenLine,
  Plug,
  Scale,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/ui'
import { config } from '@/app/config'

type InfoCard = { title: string; text: string; icon: LucideIcon }
type InfoPageData = {
  title: string
  description: string
  eyebrow: string
  cards?: InfoCard[]
  sections?: { title: string; text: string; icon?: LucideIcon }[]
  steps?: { title: string; text: string; icon: LucideIcon }[]
  callout?: { title: string; text: string; icon: LucideIcon }
}

const pages: Record<string, InfoPageData> = {
  '/about-us': {
    title: 'Good ideas, ready to share.',
    description: `${config.name} brings your ideas, writing, platform previews, and publishing workflow together in one clear workspace.`,
    eyebrow: 'About us',
    cards: [
      { title: 'Start with an idea', text: 'Collect topics in your To-do List and turn one into a post whenever inspiration strikes.', icon: Lightbulb },
      { title: 'Shape every version', text: 'Write for LinkedIn, Reddit, or your blog. Generate a starting draft, then make it your own.', icon: PenLine },
      { title: 'Keep work moving', text: 'Autosave drafts, review platform previews, and see publishing activity in one place.', icon: Clock3 },
    ],
    sections: [
      { title: 'A thoughtful path from idea to post', text: 'Create Post gives you a focused editor for your idea and a separate version for each selected destination. Use platform options, preview the result, and check the readiness guidance before you approve a post.', icon: Sparkles },
      { title: 'Your work, easy to follow', text: 'The To-do List keeps future topics close. Drafts gives you a place to continue work in progress. Connected Platforms helps manage publishing destinations, and Publishing History shows the status of each activity.', icon: ClipboardList },
    ],
    callout: { title: 'Built around your review', text: 'You stay in control: edit your content, review each selected version, and approve it before publishing or scheduling.', icon: CheckCircle2 },
  },
  '/contact-us': {
    title: 'We’re here to help.',
    description: 'Find answers in the workspace Help guide, then use the owner’s support details for account-specific assistance.',
    eyebrow: 'Contact us',
    cards: [
      { title: 'Browse the Help guide', text: 'Follow practical walkthroughs for creating drafts, connecting WordPress, and checking publishing activity.', icon: BookOpen },
      { title: 'Ask the Help widget', text: 'Open the chat button in the lower-right corner for answers grounded in the product FAQ.', icon: MessageCircle },
      { title: 'Share useful details', text: 'For a publishing question, note the destination, status, and any non-sensitive error message.', icon: ClipboardList },
    ],
    callout: { title: 'Workspace support contact', text: 'Owner or support team: [OWNER NAME — fill in]. Email: [SUPPORT EMAIL — fill in]. Phone: [PHONE — fill in, if offered]. Business address: [ADDRESS — fill in, if applicable]. Support hours: [FILL IN].', icon: Mail },
  },
  '/help': {
    title: 'Make your next post with confidence.',
    description: 'A quick walkthrough from the first note to a checked publishing result.',
    eyebrow: 'Help center',
    steps: [
      { title: 'Start with a topic', text: 'Add an idea to the To-do List, or open Create Post and write your notes in Your idea.', icon: Lightbulb },
      { title: 'Write for each destination', text: 'Select one or more platforms. Generate a starting version when available, then edit each platform tab and review its preview.', icon: PenLine },
      { title: 'Save and pick it up later', text: 'Your editor autosaves as you work. Select Save draft to save deliberately; find it later in Drafts. Copy or export text when you need it elsewhere.', icon: FileText },
      { title: 'Connect your publishing account', text: 'Open Connected Platforms. To add WordPress, enter an HTTPS site URL and request approval. Once approved, connect with your WordPress username and application password.', icon: Plug },
      { title: 'Review, approve, and track', text: 'Check each version and its readiness guidance. Choose Publish or Schedule post, review the selected versions, and approve. Follow per-destination results in Publishing History; scheduled items can also be reviewed in Calendar.', icon: FileCheck2 },
    ],
    callout: { title: 'A careful publishing habit', text: 'If a result needs attention, read its status and message in Publishing History, then verify the post at its destination before retrying.', icon: CheckCircle2 },
  },
  '/terms-and-conditions': {
    title: 'Terms and Conditions',
    description: `A plain-language draft for using ${config.name}. Owner and legal review details are listed below.`,
    eyebrow: 'Service terms · Draft',
    sections: [
      { title: 'Using the service', text: `Use ${config.name} lawfully and only with accounts, sites, and content you are authorized to manage. Keep your sign-in details secure and notify the service operator if you suspect unauthorized access.`, icon: ShieldCheck },
      { title: 'Your content and review', text: 'You remain responsible for content you create, upload, schedule, or publish. Review text, AI-assisted suggestions, facts, media, links, destination, and timing before approving a post. Follow the rules and terms of each connected platform.', icon: FileText },
      { title: 'Connected platforms and publishing', text: 'When you connect a platform, you authorize the service to use that connection to provide the selected workflow. Platform terms, permissions, limits, and availability also apply. Review scheduled posts and verify important publishing activity at the destination.', icon: Plug },
      { title: 'Service updates', text: 'Features and availability may change as the service is maintained. Keep copies of content that is important to you. The operator will publish updates to these terms with an effective date.', icon: Clock3 },
    ],
    callout: { title: 'Details for the service owner and counsel', text: 'Legal entity and operator: [FILL IN]. Governing law and jurisdiction: [FILL IN]. Dispute process and venue: [FILL IN]. Warranty and liability terms: [OWNER/COUNSEL REVIEW REQUIRED]. Effective date: [YYYY-MM-DD]. Terms contact: [EMAIL OR POSTAL ADDRESS — fill in].', icon: Scale },
  },
  '/privacy-policy': {
    title: 'Privacy Policy',
    description: `A product-specific overview of information handled by ${config.name}, with deployment details for the owner to complete.`,
    eyebrow: 'Privacy · Draft',
    sections: [
      { title: 'Information used in the workspace', text: 'The app handles ideas, drafts, platform settings, connected account details, publishing activity, and service-usage counters. Help chat history is kept in the browser where it is used; Clear chat removes that local history. In hosted use, the browser stores the sign-in session, and Supabase provides GitHub sign-in and database storage for account-linked workspace data. Hosted Help sends your question and up to four prior user messages to prepare an answer.', icon: ClipboardList },
      { title: 'AI and connected services', text: 'When hosted AI features are used, relevant prompts and content are sent to the configured AI service. The project identifies Groq as the primary provider and Gemini as a fallback after retryable failures. WordPress connection details are sent to the service API; the application password is stored in server-side credentials storage and removed when the account is disconnected. Approved WordPress content is sent to the connected site.', icon: Sparkles },
      { title: 'Storage and your choices', text: 'Workspace storage depends on the installation: local demonstration data is kept in browser storage, while hosted workspaces use their configured Supabase project. Production hosting provider and data locations: [OWNER TO FILL IN]. Retention periods and backup schedule: [OWNER TO FILL IN]. To request access, correction, export, or deletion, contact: [PRIVACY CONTACT — fill in].', icon: ShieldCheck },
    ],
    callout: { title: 'Owner details to complete', text: 'Privacy contact name: [FILL IN]. Email and postal address: [FILL IN]. Hosting provider, AI and other processors: [VERIFY AGAINST DEPLOYMENT]. Data locations and retention periods: [FILL IN]. Access, correction, export, deletion, and privacy-rights process: [OWNER/COUNSEL TO COMPLETE]. Effective date: [YYYY-MM-DD].', icon: Mail },
  },
}

export default function InfoPage() {
  const { pathname } = useLocation()
  const page = pages[pathname]
  if (!page) return null
  const CalloutIcon = page.callout?.icon

  return (
    <div className="info-page">
      <div className="info-hero">
        <span className="info-eyebrow">{page.eyebrow}</span>
        <PageHeader title={page.title} description={page.description} />
      </div>

      {page.cards && (
        <div className="info-card-grid">
          {page.cards.map(({ title, text, icon: Icon }, index) => (
            <article className="card info-feature-card" key={title}>
              <span className="info-icon" aria-hidden="true"><Icon size={20} /></span>
              <span className="info-card-index">0{index + 1}</span>
              <h2>{title}</h2>
              <p>{text}</p>
            </article>
          ))}
        </div>
      )}

      {page.steps && (
        <ol className="info-steps">
          {page.steps.map(({ title, text, icon: Icon }, index) => (
            <li className="card info-step-card" key={title}>
              <span className="info-step-number">{index + 1}</span>
              <span className="info-icon" aria-hidden="true"><Icon size={19} /></span>
              <div><h2>{title}</h2><p>{text}</p></div>
              {index < page.steps!.length - 1 && <ArrowRight className="info-step-arrow" size={17} aria-hidden="true" />}
            </li>
          ))}
        </ol>
      )}

      {page.sections && (
        <div className="info-sections">
          {page.sections.map(({ title, text, icon: Icon }) => (
            <article className="card info-detail-card" key={title}>
              {Icon && <span className="info-icon" aria-hidden="true"><Icon size={19} /></span>}
              <div><h2>{title}</h2><p>{text}</p></div>
            </article>
          ))}
        </div>
      )}

      {page.callout && (
        <aside className="info-callout">
          <span className="info-callout-icon" aria-hidden="true">{CalloutIcon && <CalloutIcon size={20} />}</span>
          <div><h2>{page.callout.title}</h2><p>{page.callout.text}</p></div>
        </aside>
      )}

      <nav className="info-related" aria-label="Related pages">
        <Link to="/create">Create a post <ArrowRight size={15} /></Link>
        <Link to="/integrations">Connected Platforms <ArrowRight size={15} /></Link>
        <Link to="/history">Publishing History <ArrowRight size={15} /></Link>
        <Link className="info-back-link" to="/">Back to workspace</Link>
      </nav>
    </div>
  )
}
