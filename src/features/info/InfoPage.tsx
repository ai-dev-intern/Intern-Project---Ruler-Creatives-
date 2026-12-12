import { Link, useLocation } from 'react-router'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileCheck2,
  FileText,
  Flag,
  Lightbulb,
  Mail,
  MessageCircle,
  PenLine,
  Plug,
  Scale,
  ShieldCheck,
  Sparkles,
  Star,
  type LucideIcon,
} from 'lucide-react'
import { PageHeader } from '@/components/shared/ui'
import { config } from '@/app/config'

type InfoPageKey = 'about' | 'contact' | 'help' | 'terms' | 'privacy'
type InfoCard = { title: string; text: string; icon: LucideIcon; href?: string; action?: string }
type InfoSection = { title: string; text: string; icon?: LucideIcon }
type InfoStep = { title: string; text: string; icon: LucideIcon }
type InfoPageData = {
  kind: InfoPageKey
  title: string
  description: string
  eyebrow: string
  cards?: InfoCard[]
  sections?: InfoSection[]
  steps?: InfoStep[]
  flow?: InfoStep[]
  callout?: { title: string; text: string; icon: LucideIcon }
}

const pages: Record<string, InfoPageData> = {
  '/about-us': {
    kind: 'about',
    eyebrow: 'About us',
    title: 'Good ideas, ready to share.',
    description: `${config.name} brings your ideas, writing, previews, and publishing workflow together in one clear workspace.`,
    flow: [
      { title: 'Collect', text: 'Save a topic in your To-do List.', icon: Lightbulb },
      { title: 'Create', text: 'Shape your idea in the editor.', icon: PenLine },
      { title: 'Adapt', text: 'Prepare a version for each platform.', icon: Sparkles },
      { title: 'Publish', text: 'Approve, schedule, and track activity.', icon: CheckCircle2 },
    ],
    sections: [
      { title: 'Write with context', text: 'Create Post gives you a focused space for your idea and a separate version for each selected destination. Add the details that matter, preview the result, and review it before you approve a post.', icon: FileText },
      { title: 'Keep the whole process in view', text: 'The To-do List keeps future topics close. Drafts holds work in progress, Connected Platforms helps manage destinations, and Publishing History shows activity by platform.', icon: ClipboardList },
    ],
    callout: { title: 'Your voice stays yours', text: 'Edit every version, review the destination and timing, and approve the content before it is published or scheduled.', icon: CheckCircle2 },
  },
  '/contact-us': {
    kind: 'contact',
    eyebrow: 'Contact us',
    title: 'How can we help?',
    description: 'Choose the best route for a quick answer or a question for your workspace owner.',
    cards: [
      { title: 'Help guide', text: 'Follow walkthroughs for creating content, connecting a publishing destination, and checking activity.', icon: BookOpen, href: '/help', action: 'Browse Help' },
      { title: 'Share feedback', text: 'Rate your experience and leave a suggestion to help shape the workspace.', icon: Star, href: '/feedback', action: 'Leave feedback' },
      { title: 'Raise a complaint', text: 'Tell us about a concern and choose whether to add contact details.', icon: Flag, href: '/complaint', action: 'Write a report' },
      { title: 'In-app Help', text: 'Open the chat button in the lower-right corner for answers based on the product FAQ.', icon: MessageCircle, action: 'Open the Help chat' },
    ],
    callout: { title: 'Workspace support details', text: 'Owner or support team: [OWNER NAME — fill in]. Email: [SUPPORT EMAIL — fill in]. Phone: [PHONE — fill in, if offered]. Business address: [ADDRESS — fill in, if applicable]. Support hours: [FILL IN].', icon: Mail },
  },
  '/help': {
    kind: 'help',
    eyebrow: 'Help center',
    title: 'From first idea to follow-through.',
    description: 'Use this quick path to create, save, connect, and track your content.',
    steps: [
      { title: 'Start with a topic', text: 'Add an idea to the To-do List, or open Create Post and write your notes in Your idea.', icon: Lightbulb },
      { title: 'Shape platform versions', text: 'Select one or more destinations. Create a starting draft, edit each version, and review how it will appear.', icon: PenLine },
      { title: 'Save and continue later', text: 'The editor autosaves as you work. Choose Save draft to save explicitly, then reopen it in Drafts. Copy or export text when useful.', icon: FileText },
      { title: 'Connect a publishing site', text: 'Open Connected Platforms, enter the site address, and request approval. After approval, follow the prompts to connect a site you are authorized to manage.', icon: Plug },
      { title: 'Approve and track', text: 'Review each version and its guidance. Choose Publish or Schedule post, approve the selected content, then follow results in Publishing History. Scheduled items also appear in Calendar.', icon: FileCheck2 },
    ],
    callout: { title: 'Keep your publishing history close', text: 'Publishing History brings each destination’s activity and status together so you can follow your posts.', icon: CheckCircle2 },
  },
  '/terms-and-conditions': {
    kind: 'terms',
    eyebrow: 'Service terms · Draft',
    title: 'Terms and Conditions',
    description: `A plain-language draft for using ${config.name}. Owner and legal review details are clearly marked.`,
    sections: [
      { title: 'Using the service', text: `Use ${config.name} lawfully and only with accounts, sites, and content you are authorized to manage. Keep your sign-in details secure and notify the service operator if you suspect unauthorized access.`, icon: ShieldCheck },
      { title: 'Your content and review', text: 'You remain responsible for content you create, upload, schedule, or publish. Review your writing, suggestions, facts, media, links, destination, and timing before approving a post. Follow the terms that apply to your connected accounts.', icon: FileText },
      { title: 'Connected accounts and publishing', text: 'When you connect an account, you authorize the service to use it for the workflow you select. Review your scheduled posts and publishing activity in the workspace and at your chosen destination.', icon: Plug },
      { title: 'Updates to these terms', text: 'The operator may update these terms. Updated terms will include an effective date and be available to users.', icon: Clock3 },
    ],
    callout: { title: 'Owner and counsel review', text: 'Legal entity and operator: [FILL IN]. Governing law and jurisdiction: [FILL IN]. Dispute process and venue: [FILL IN]. Warranty and liability terms: [OWNER/COUNSEL REVIEW REQUIRED]. Effective date: [YYYY-MM-DD]. Terms contact: [EMAIL OR POSTAL ADDRESS — fill in].', icon: Scale },
  },
  '/privacy-policy': {
    kind: 'privacy',
    eyebrow: 'Privacy · Draft',
    title: 'Privacy Policy',
    description: `A clear overview of information used by ${config.name}, with a few details for the owner to complete.`,
    sections: [
      { title: 'Information you provide', text: 'To provide your workspace, the service uses account details, ideas, drafts, destination settings, connected account details, publishing activity, and service usage records. Feedback submissions include your rating, suggestion, and whether you choose to publish them on the dashboard. Complaints include the issue type and description, plus your optional name and email if you choose to share them. Saved Help chat history can be cleared with Clear chat. When you ask the Help guide a question, your message and up to four earlier messages you sent are used to prepare an answer.', icon: ClipboardList },
      { title: 'Writing assistance and publishing', text: 'When you request writing assistance, the relevant request and content are shared with the service providers that prepare suggestions. When you connect a publishing destination, the account details you provide are used to maintain that connection. Content you approve is sent to the destination you select. Provider names and roles: [OWNER TO CONFIRM AND FILL IN].', icon: Sparkles },
      { title: 'Your choices and information requests', text: 'You can edit or remove drafts, clear saved Help chat history, and disconnect a publishing account. Contact the owner to request access, correction, export, or deletion of your information. Information storage location and retention period: [OWNER TO FILL IN]. Privacy contact: [FILL IN].', icon: ShieldCheck },
    ],
    flow: [
      { title: 'Workspace', text: 'Ideas, drafts, settings, and publishing records.', icon: ClipboardList },
      { title: 'Account details', text: 'Used to provide sign-in and associate your workspace activity.', icon: ShieldCheck },
      { title: 'Writing requests', text: 'The relevant content is used to prepare writing suggestions.', icon: Sparkles },
      { title: 'Publishing destinations', text: 'Connected account details and approved content go to your selected destination.', icon: Plug },
    ],
    callout: { title: 'Privacy details for the owner to complete', text: 'Owner or legal entity: [FILL IN]. Privacy contact name and email: [FILL IN]. Service providers and their roles: [CONFIRM AND FILL IN]. Information storage location and retention period: [FILL IN]. How to request access, correction, export, or deletion: [FILL IN]. Applicable privacy rights and contact: [OWNER/COUNSEL TO COMPLETE]. Effective date: [YYYY-MM-DD].', icon: Mail },
  },
}

export default function InfoPage() {
  const { pathname } = useLocation()
  const page = pages[pathname]
  if (!page) return null
  const CalloutIcon = page.callout?.icon

  return (
    <div className={`info-page info-page-${page.kind}`}>
      <div className="info-hero">
        <span className="info-eyebrow">{page.eyebrow}</span>
        <PageHeader title={page.title} description={page.description} />
      </div>

      {page.kind === 'about' && page.flow && (
        <section className="about-workflow" aria-label="Content workflow">
          {page.flow.map(({ title, text, icon: Icon }, index) => (
            <div className="about-flow-step" key={title}>
              <span className="about-flow-icon"><Icon size={22} /></span>
              <span className="about-flow-count">0{index + 1}</span>
              <h2>{title}</h2><p>{text}</p>
              {index < page.flow!.length - 1 && <ArrowRight className="about-flow-arrow" size={20} aria-hidden="true" />}
            </div>
          ))}
        </section>
      )}

      {page.kind === 'contact' && page.cards && (
        <div className="contact-options">
          {page.cards.map(({ title, text, icon: Icon, href, action }) => (
            <article className="contact-option" key={title}>
              <span className="contact-option-icon"><Icon size={21} /></span>
              <h2>{title}</h2><p>{text}</p>
              {href ? <Link to={href}>{action}<ArrowRight size={15} /></Link> : action && <span className="contact-option-hint">{action}</span>}
            </article>
          ))}
        </div>
      )}

      {page.kind === 'help' && page.steps && (
        <ol className="help-walkthrough">
          {page.steps.map(({ title, text, icon: Icon }, index) => (
            <li className="help-step" key={title}>
              <div className="help-step-rail"><span>{index + 1}</span>{index < page.steps!.length - 1 && <i />}</div>
              <article className="help-step-body">
                <span className="help-step-icon"><Icon size={19} /></span>
                <div><h2>{title}</h2><p>{text}</p></div>
              </article>
            </li>
          ))}
        </ol>
      )}

      {page.kind === 'terms' && page.sections && (
        <div className="terms-document">
          {page.sections.map(({ title, text, icon: Icon }, index) => (
            <section className="terms-clause" key={title}>
              <span className="terms-clause-number">{String(index + 1).padStart(2, '0')}</span>
              <div className="terms-clause-copy">
                {Icon && <span className="terms-clause-icon"><Icon size={17} /></span>}
                <h2>{title}</h2><p>{text}</p>
              </div>
            </section>
          ))}
        </div>
      )}

      {page.kind === 'privacy' && page.sections && (
        <div className="privacy-layout">
          <div className="privacy-sections">
            {page.sections.map(({ title, text, icon: Icon }) => (
              <section className="privacy-section" key={title}>
                {Icon && <span className="privacy-section-icon"><Icon size={18} /></span>}
                <div><h2>{title}</h2><p>{text}</p></div>
              </section>
            ))}
          </div>
          {page.flow && <aside className="privacy-flow">
            <span className="info-eyebrow">Your information</span>
            <h2>Information used to support your work</h2>
            {page.flow.map(({ title, text, icon: Icon }) => (
              <div className="privacy-flow-node" key={title}>
                <span><Icon size={18} /></span><div><strong>{title}</strong><p>{text}</p></div>
              </div>
            ))}
          </aside>}
        </div>
      )}

      {page.callout && (
        <aside className={`info-callout info-callout-${page.kind}`}>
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
