import { Link, useLocation } from 'react-router'
import { PageHeader } from '@/components/shared/ui'
import { config } from '@/app/config'

const pages = {
  '/about-us': {
    title: 'About Us',
    description: `${config.name} is a workspace for preparing and tracking social and blog content.`,
    sections: [
      {
        title: 'What the app does',
        paragraphs: [
          'Collect ideas, write a post, prepare platform-specific versions, preview and check them, then save, schedule, or submit them for publishing. Drafts autosave while you edit. The To-do List keeps topics for later, while Drafts and Publishing History help you find work and review its status.',
          'The editor supports LinkedIn, Reddit, and blog content. AI-assisted generation and refinement are available when the hosted AI service is configured. You can edit generated suggestions before using them.',
        ],
      },
      {
        title: 'Confirmed publishing support',
        paragraphs: [
          'In the hosted MVP, WordPress is the live publishing integration. LinkedIn and Reddit publishing results are simulated until live provider access is configured. In demo mode, account connections and publishing activity are also demonstrations. Check the labels in the app and Publishing History to tell simulated activity from live publishing.',
          'The available features depend on the workspace configuration. Scheduling, sign-in, AI, and integrations may be unavailable in a local demo or an installation where they have not been configured.',
        ],
      },
    ],
  },
  '/contact-us': {
    title: 'Contact Us',
    description: 'Use the configured support route or ask the workspace owner to provide contact details.',
    sections: [
      {
        title: 'In-app help',
        paragraphs: [
          'Open the Help widget in the lower-right corner to ask a product question. Hosted answers use the project FAQ; the widget is not a staffed support channel and cannot promise a response from a person.',
          'For a publishing issue, include the page, destination, status, and non-sensitive error text. Do not send passwords, WordPress application passwords, access tokens, or other credentials.',
        ],
      },
      {
        title: 'Owner contact details',
        paragraphs: [
          'No support email address, phone number, or postal address is configured in this project. Workspace owner: [OWNER NAME OR LEGAL ENTITY — fill in]. Support email: [SUPPORT EMAIL — fill in]. Postal address, if applicable: [BUSINESS ADDRESS — fill in]. Support hours and response expectations: [FILL IN].',
          'Before contacting the owner, check Connected Platforms and Publishing History for account status and the reported result.',
        ],
      },
    ],
  },
  '/help': {
    title: 'Help',
    description: 'Practical steps for creating content, connecting a destination, and checking its status.',
    sections: [
      {
        title: 'Create and save content',
        paragraphs: [
          'Open Create Post. Select one or more destinations, enter your idea or notes, and use Generate content if AI is available. Select a platform tab to edit that version and inspect its preview. You can copy or export the text. The editor autosaves as you work; use Save draft to save explicitly, then reopen it from Drafts. Ideas can also be saved in the To-do List and opened in the editor later.',
          'Before submitting, check each selected version and its readiness panel. Choose Publish or Schedule post, review the selected versions, and check the approval box. Scheduling requires a future date and time, interpreted in your device’s local timezone.',
        ],
      },
      {
        title: 'Connect platforms and check publishing',
        paragraphs: [
          'Open Connected Platforms. In demo mode, Connect demo account only changes demonstration data. In hosted mode, LinkedIn and Reddit are preview-only in this MVP. To connect WordPress, request approval for an HTTPS site URL; after approval, enter the WordPress username and an application password. Connect only a site you are authorized to manage. Disconnecting removes the saved connection credential.',
          'Open Publishing History to see status and any reported error for each destination. Scheduled items can also be reviewed in Calendar when scheduling is enabled. If a WordPress result is marked Uncertain, check the WordPress site before taking further action; the app holds ambiguous outcomes for review instead of automatically retrying. Correct the reported issue before retrying a failed item.',
        ],
      },
      {
        title: 'Demo and preview limits',
        paragraphs: [
          'The default configuration enables the local mock API. In that mode, account connections, publication, and scheduling are simulated and do not post to live services. In hosted mode, WordPress is the only live publisher in this MVP; LinkedIn and Reddit activity remains visibly simulated until live access is configured. AI generation and hosted Help answers require a configured backend and AI provider. A preview or simulated success is not confirmation that a live destination received a post.',
        ],
      },
    ],
  },
  '/terms-and-conditions': {
    title: 'Terms and Conditions',
    description: `Draft terms for ${config.name}. Owner and legal review required before launch.`,
    sections: [
      {
        title: 'Draft — service and acceptable use',
        paragraphs: [
          `${config.name} provides tools to collect ideas, prepare and edit content, connect supported publishing accounts, and track publishing activity. Use the service lawfully and only with accounts, sites, and content you are authorized to manage. Keep your sign-in credentials secure and promptly tell the operator about suspected unauthorized account use.`,
          'You are responsible for your content and for checking generated suggestions, facts, rights, links, media, destination, and schedule before approving them. AI output may be inaccurate or unsuitable. You must comply with the rules and terms of each destination platform.',
        ],
      },
      {
        title: 'Draft — publishing and availability',
        paragraphs: [
          'A publishing or scheduling action requires your approval of the selected platform versions. Delivery may fail, be delayed, or be affected by account permissions, network conditions, or a third-party platform. Demo and preview activity is simulated and is not a live publication. Check the destination directly for important posts, especially when a result is uncertain.',
          'Features may change or be unavailable. Keep separate copies of important content. To the extent permitted by applicable law, the operator does not promise uninterrupted availability or that generated content will be accurate. [OWNER/COUNSEL: review warranties, liability limits, exclusions, remedies, and mandatory consumer protections; do not publish this draft as a final clause without legal review.]',
        ],
      },
      {
        title: 'Owner and legal review required',
        paragraphs: [
          'Legal entity and operator: [FILL IN]. Governing law and jurisdiction: [FILL IN]. Dispute resolution and venue: [FILL IN]. Effective date: [YYYY-MM-DD]. Terms contact: [CONTACT EMAIL OR ADDRESS]. Notice and termination process: [FILL IN]. Have qualified counsel review these terms, including liability and warranty language, before public use.',
        ],
      },
    ],
  },
  '/privacy-policy': {
    title: 'Privacy Policy',
    description: `Verified product data flows and owner-fillable details for ${config.name}.`,
    sections: [
      {
        title: 'Information the app processes',
        paragraphs: [
          'In the default mock mode, ideas, drafts, platform settings, accounts, and publishing history are stored in browser local storage. In hosted mode, the app uses Supabase for GitHub sign-in and stores account-linked profiles, drafts, connected accounts, publishing history and jobs, usage counters, and WordPress connection credentials in the configured Supabase project. The browser stores the current authentication session in local storage. Help chat history is stored in that browser; Clear chat removes that local history. The hosted Help request sends up to four prior messages with a new question.',
          'When AI features are used in hosted mode, the server may send the relevant prompt and content to the configured Groq provider, with Gemini used as a fallback after retryable provider failures. The project documentation says AI prompts, responses, and API keys are not logged by this service. The code does not establish the providers’ own retention or processing practices; review their current terms and privacy notices.',
        ],
      },
      {
        title: 'Publishing, storage, and sharing',
        paragraphs: [
          'When you connect WordPress, your site URL and username are used for the connection, and the application password is sent to the server API and stored in the server-only provider_credentials table. Disconnecting the account deletes its saved credential. When you approve publication, the selected content is sent to the connected WordPress site. LinkedIn and Reddit results in this MVP are simulated, not live submissions. Supabase, GitHub authentication, Groq, Gemini, and a WordPress site you choose are the third-party services identifiable from the project. The deployment host and any other configured processors are owner-dependent.',
          'The repository does not specify the production Supabase project, its hosting region, provider retention periods, backup/deletion schedule, operational access controls, or a process for privacy requests. Owner: fill in actual hosting and processor list, data locations, retention periods, security practices, and procedures for access, correction, export, and deletion. Deleting your account or content may require contacting the operator; the app does not document a complete self-service account deletion flow.',
        ],
      },
      {
        title: 'Privacy contact and effective date',
        paragraphs: [
          'Privacy contact: [OWNER TO FILL IN NAME, EMAIL, AND POSTAL ADDRESS]. Effective date: [YYYY-MM-DD]. Applicable privacy rights and complaint contact: [OWNER/COUNSEL TO COMPLETE for the jurisdictions served]. The operator must verify this notice against the deployed configuration and all actual data flows before launch, and update it when those practices change.',
        ],
      },
    ],
  },
} as const

export default function InfoPage() {
  const { pathname } = useLocation()
  const page = pages[pathname as keyof typeof pages]
  if (!page) return null

  return (
    <div className="info-page">
      <PageHeader title={page.title} description={page.description} />
      <div className="info-sections">
        {page.sections.map((section) => (
          <section className="card info-card" key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </section>
        ))}
      </div>
      <Link className="info-back-link" to="/">Back to workspace</Link>
    </div>
  )
}
