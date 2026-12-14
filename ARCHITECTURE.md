# Architecture

```mermaid
flowchart LR
  UI[React feature routes] --> Contract[Typed service contracts]
  Contract --> Mock[Mock adapter]
  Contract --> Gateway[HTTP gateway adapter]
  Mock --> Repo[LocalStorage repository]
  Mock --> Rules[Generation and readiness rules]
  Gateway --> API[Supabase Edge API]
  UI --> Auth[Supabase Auth]
  API --> Database[Postgres]
  API --> AI[Groq and Gemini]
  API --> WordPress[WordPress REST API]
  Cron[Supabase Cron] --> Worker[Publishing worker]
  Worker --> Database
  Worker --> WordPress
```

## Source boundaries

| Area                                                | Responsibility                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------- |
| `src/app`                                           | Environment and route composition                                     |
| `src/components/ui`                                 | Source-owned shadcn-style button and dialog primitives                |
| `src/components/shared` and `src/components/layout` | Navigation, feedback, page sections and common display components     |
| `src/features`                                      | Lazy-loaded pages, platform editors, publishing and product workflows |
| `src/types` and `src/services/api`                  | Domain models, service interfaces and the HTTP adapter                |
| `src/services/mock` and `src/mocks`                 | Simulated handlers, storage, fixture creation and status injection    |
| `src/services/ai` and `src/services/publishing`     | Pure generation, validation and publishing transition logic           |
| `src/stores`                                        | Zustand workspace preferences, developer flags, and notifications     |
| `src/hooks`                                         | Shared asynchronous resource handling                                 |
| `src/styles`                                        | Tailwind and theme tokens                                             |
| `supabase/functions`                                | Hosted API, AI providers, and publishing worker                       |
| `supabase/migrations` and `supabase/tests`           | Postgres schema, RLS, quota and scheduling functions, and checks      |

Draft content, selection, per-platform settings, generation undo and in-flight requests are scoped to the editor. Draft and publication records live behind service contracts. The mock adapter commits per-platform publication outcomes in one repository write. Mock scheduling processes due posts when the app opens, receives focus or reaches its next polling interval. Browser simulation requires an open app to process posts.

The mock generator uses supplied text and configurable templates. Language selects localized template text while preserving the supplied facts in their original language. Validation uses deterministic rules, and the assessment section provides separately labelled mock suggestions. Weekly progress counts simulated publications from the start of the local calendar week.

The demo snapshot belongs to a browser origin. Draft timestamps protect against stale updates within the mock repository. In hosted mode, drafts belong to the authenticated account and can be opened from either workspace type. Postgres policies and server routes enforce account ownership. The API and worker use the publication queue for approvals, quota checks, and due-job claims. Postiz is a product reference and is not part of the deployed stack.

## Poster design and media

`src/features/poster` contains the composer entry point, designer, layout geometry, crop and text fitting, and Canvas 2D renderer. Preview and export draw the same design through that renderer. Each draft's optional `poster` stores the design and rendered PNG key. Individual post versions store their optional `posterAsset` key, so a design can be saved without attaching it and caption/body changes stay independent.

Demo drafts keep metadata in the existing LocalStorage repository and binaries in IndexedDB. Hosted drafts keep metadata in the existing Postgres JSONB payload. The browser uses the current user access token and public anon key for private `poster-assets` Storage requests. Storage RLS limits authenticated reads and inserts to the user's prefix. Asset names use SHA-256 digests, and objects are immutable through the client policies. The approval hash and publication job snapshot include the attached PNG key. Editing a draft after scheduling keeps the queued image unchanged.

The WordPress worker reads the approved PNG by account owner, verifies its dimensions and digest, uploads it to the approved site's Media Library, and uses the returned ID as `featured_media`. A rejected post triggers an attempt to remove its uploaded media. An ambiguous upload or publish response is marked **Uncertain**. Check the Media Library and posts on the WordPress site before retrying.
