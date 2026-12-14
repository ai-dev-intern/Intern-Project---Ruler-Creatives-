# ContentStudio MVP

ContentStudio is a React, Vite, TypeScript, and Tailwind workspace for creating platform-specific posts, managing drafts, approving posts, scheduling, and reviewing publication history. It preserves the local demo workflows; hosted mode uses Supabase Auth, Postgres, and Edge Functions.

## Local demo

Use Node.js 20.19+ or 22.12+ and npm:

```sh
npm ci
npm run dev
```

By default, the app uses demonstration data, deterministic template generation, and simulated publishing. No credentials or external services are needed. Do not turn demo mode off until Supabase and the frontend environment are configured.

## Run the hosted stack locally

1. Copy `.env.example` to `.env.local` and set `VITE_ENABLE_MOCK_API=false`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. These are public frontend settings. Keep service-role keys, AI provider keys, and WordPress passwords in server configuration.
2. Install and start the Supabase CLI local stack (`supabase start`), then run `supabase db reset` to apply migrations. Run the database policy/quota tests with `supabase test db`.
3. Configure GitHub OAuth in the Supabase dashboard or local Auth config. Set the GitHub OAuth callback to `https://<project-ref>.supabase.co/auth/v1/callback`; add `http://localhost:5173/auth/callback` and your hosted `/auth/callback` URL to Supabase Auth redirect URLs.
4. Create an ignored `.env.supabase` file with the local Edge Function settings below, including `GROQ_API_KEY`, `GEMINI_API_KEY`, and `APP_ORIGIN=http://localhost:5173`. Serve functions with `supabase functions serve --env-file .env.supabase`.
5. Run `npm run dev`, sign in through GitHub, and use the protected workspace.

Hosted mode does not silently fall back to mock persistence. If Supabase is unavailable, the UI reports an error.

## Features and limits

- Connected Platforms shows your saved platform preferences separately from account connections. Choose preferences and appearance in Settings. Developer accounts start in Evening mode and Business Owner accounts start in Daylight mode. Saved themes are remembered per workspace in the current browser.

- Drafts, connected account records, jobs, publication history, and usage records are scoped to the authenticated user with Postgres RLS. Server routes also scope and verify every user-owned record.
- Create Post lets you generate or refine a selected platform's description in Normal or Human style. Edit the resulting suggestion and apply it when ready. The **Use template** action works without provider access.
- The Help mascot shows a greeting to visitors. Hosted answers require sign-in and are grounded in the project FAQ. Up to 40 messages remain in browser storage for the signed-in account on that browser. Clear chat deletes that history. At most four prior messages are sent with a new question.
- Feedback and complaints save to the current browser in demo mode. Hosted submissions are stored in `user_submissions`; the **Feedback Inbox** is available to trusted workspace reviewers listed in `WORDPRESS_APPROVAL_ADMIN_IDS`. Feedback appears in the dashboard carousel only when the user explicitly chooses to publish it; workspace reviewers can remove it. Complaints remain private and no sample reviews are seeded.
- Publishing requires explicit approval. Publication limits are 3 destination posts per UTC day and 30 per UTC month. Scheduled items count on their intended UTC date and retries reuse their original reservation. Simulated social posts do not use the live publishing quota.
- WordPress is the only live publisher in this MVP. Connect only a site you are authorized to test, using a WordPress application password. LinkedIn and Reddit results are visibly marked as simulated until their live provider access is configured.
- The default and CI publishing tests use the mock provider. Ambiguous WordPress outcomes are marked **Uncertain** and are not automatically retried; verify the test site before taking further action.

## Poster Designer

From **Create Post** or an existing draft, select a platform and choose **Create poster**. Upload up to four of your own photos and preview them in five styles. Editorial starts with the headline, Gallery starts with the hero photo, Split places text beside the hero, Framed adds a border and centered text, and Mosaic groups supporting photos beside the hero. Switch styles to compare layouts with the same photos, text, and colors. Expand a photo to select the hero, change the order, or adjust its crop.

**Download PNG** exports the 1080 × 1350 preview. **Save and attach** saves the design, attaches the PNG to the current post, and saves the draft. With the attachment checkbox cleared, the design is still saved with the draft.

Use **Edit poster** to reopen the design. Each draft holds one shared design. Open it from another eligible platform tab and select **Attach poster to this post** to reuse it there. Saving design changes updates the attached versions in that draft. On a draft without a design, choose **Use a saved poster** in the designer to copy a design from another draft. Caption and article fields are edited separately.

| Post type or destination | Poster attachment | Publishing |
| --- | --- | --- |
| WordPress article | Featured image | Hosted publish and schedule with an approved WordPress connection that can upload media. Demo scheduling is simulated. |
| LinkedIn post | Image in the saved version and preview | Save/export. Scheduling is simulated. |
| Dev.to or Hashnode article | Image in the saved version and preview | Save/export. Versions with a poster stay in drafts. |
| Facebook or Instagram post | Image on the Business draft | Save/export. Planned post times are for reference. |
| Reddit text or link post | Design saved with the draft | Export the PNG separately. |
| YouTube Shorts | Design saved with the draft | Export the PNG separately. Shorts uses video. |

JPEG, PNG, and WebP inputs are limited to 12 MB and 32 megapixels each. Processing and export run in the browser. Sources are resized to at most 1,800 pixels on the long edge before saving. The demo stores image blobs in IndexedDB for the current browser origin. Hosted mode requires the `202612140001_poster_assets.sql` migration and the updated API and worker. Authenticated uploads go to a private bucket, up to 8 MiB per object. The bucket keeps old assets so duplicated drafts, reused designs, retries, and already scheduled publications can still reference them. Automatic cleanup is outside this version.

## Secrets and services

Set hosted Edge Function secrets with `supabase secrets set` (never use a `VITE_` name). For PowerShell, provide each `NAME=value` as a separate argument:

```sh
supabase secrets set GROQ_API_KEY=... GEMINI_API_KEY=... GROQ_MODEL=openai/gpt-oss-20b GEMINI_MODEL=gemini-3.5-flash-lite
supabase secrets set APP_ORIGIN=https://your-pages-domain.example WORDPRESS_ALLOWED_HOSTS=authorized-test.example WORKER_SECRET=...
```

Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` inside Edge Functions. Do not copy the service-role key into the frontend or `.env.local`. `APP_ORIGIN` accepts comma-separated exact frontend origins (for example, production and a controlled preview origin). `WORDPRESS_ALLOWED_HOSTS` is an optional comma-separated list of previously approved exact hostnames. New approvals can be managed in ContentStudio. Application passwords are sent only to the API function and held in the server-only `provider_credentials` table. Disconnecting an account removes its saved credential.

Required account setup:

- A Supabase project on a plan with Auth, Postgres, Edge Functions, and Cron/`pg_cron` + `pg_net` enabled.
- A GitHub OAuth app configured in Supabase Auth. The OAuth app callback is `https://<project-ref>.supabase.co/auth/v1/callback`; the Supabase redirect allowlist must include the final Cloudflare Pages URL and local callback.
- Groq and Gemini API keys with access to the configured text models. The defaults are [Groq GPT-OSS 20B](https://console.groq.com/docs/models) and [Gemini 3.5 Flash-Lite](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite).
- For live WordPress publishing, an HTTPS WordPress site, a user authorized to publish with an application password, and approval for the site's hostname. LinkedIn and Reddit remain previews.

### Approve WordPress sites in ContentStudio

1. In Supabase **Authentication → Users**, copy the UUID of each trusted ContentStudio reviewer. Set `WORDPRESS_APPROVAL_ADMIN_IDS` as an Edge Function secret with those UUIDs separated by commas. Reviewers sign in normally with those same accounts.
2. In ContentStudio **Connected Platforms**, enter a WordPress site URL and select **Check site or request approval**. A new hostname becomes pending. The request needs no WordPress credentials and makes no outbound request to the site.
3. A reviewer opens **WordPress site approvals**, verifies the hostname belongs to an authorized public site, and approves it. The approval applies to all accounts on that hostname. The requester selects **Check approval again**, then enters their own WordPress username and Application Password.
4. Use **Revoke** to stop future publishing to that hostname. The worker rechecks approval before sending each post. Existing `WORDPRESS_ALLOWED_HOSTS` entries continue to work, and an explicit dashboard review decision takes precedence over an environment entry.

### AI fallback and usage limits

Description generation, refinement, and FAQ replies share a single Edge Function service. Groq is primary. On a retryable failure such as a timeout, 429, or 5xx, the service sends the same prompt to Gemini. Supabase stores the Groq cooldown across API instances. It uses the provider's `Retry-After` when present and 30 seconds otherwise. After the cooldown, a single request probes Groq while other requests continue to use Gemini. A successful probe restores Groq as primary.

Each provider gets up to eight seconds per attempt, with bounded prompt and response sizes. A fallback uses one ContentStudio request. The existing quotas remain three description requests and five Help requests per user per UTC day, plus 150,000 tokens app-wide per UTC day. The app reserves enough of that budget for both attempts and reconciles it when the request finishes. Provider request counts and token usage have separate daily budgets. Set `GROQ_DAILY_REQUEST_LIMIT`, `GROQ_DAILY_TOKEN_LIMIT`, `GEMINI_DAILY_REQUEST_LIMIT`, and `GEMINI_DAILY_TOKEN_LIMIT` as server-side overrides. Each provider defaults to 1,000 attempts and 150,000 tokens per UTC day. Attempts without a confirmed token count are tracked separately using the reservation estimate when usage is uncertain.

Invalid inputs, session errors, and exhausted ContentStudio quotas are handled before switching providers. If the available providers fail, the app shows a retry message and keeps the editor or chat input. The service doesn't log prompts, responses, or API keys.

## Enable scheduled processing

Migrations create and constrain the publication queue and claim jobs atomically using `FOR UPDATE SKIP LOCKED`. Create two Supabase Vault secrets after deploying the project:

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/publish-worker', 'contentstudio_worker_url');
select vault.create_secret('<the same WORKER_SECRET value>', 'contentstudio_worker_secret');
```

Then schedule the protected worker once per minute:

```sql
select cron.schedule(
  'contentstudio-publish-worker',
  '* * * * *',
  $$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'contentstudio_worker_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'contentstudio_worker_secret')
      ),
      body := '{}'::jsonb
    );
  $$
);
```

Deploy both functions before enabling the schedule. The worker secret is only in Edge Function secrets and Vault; never place it in a frontend variable or expose the worker URL from the UI.

## Optional GitHub Pages demo

The GitHub Pages workflow runs only when manually started from **Actions → Deploy ContentStudio demo to GitHub Pages** on the default branch. It requires the repository's Pages source to be set to **GitHub Actions**. The build uses relative assets, hash routes such as `/#/create`, and mock services. The hosted app is deployed through Cloudflare Pages.

## Configure hosted signup emails

Enable email signups and **Confirm email** in the hosted Supabase Auth settings. Set the email OTP length to six digits (the Auth Management API field is `mailer_otp_length`). In **Email Templates > Confirm signup**, set the subject to **Your ContentStudio verification code** and use [the signup code template](supabase/templates/confirmation.html). The template inserts the one-time code with `{{ .Token }}`.

Configure a production SMTP provider in Supabase Auth for delivery to public users. The local Supabase configuration already enables six-digit codes and uses the included template. Local signup emails are captured by the Supabase development mail inbox.

## Developer and Business owner workspaces

Both workspaces use the same Supabase account and password. Users choose a workspace after signing in. Hosted drafts are shared between the two workspace types for the same account. Workspace usernames are role specific. Browser storage for preferences, to-do items, and Help history is scoped to the account and workspace type. Legacy browser-wide preferences and to-do items are left unassigned because they do not record an account owner.

## Deploy to Cloudflare Pages

1. Create a Cloudflare Pages project connected to this repository. Use build command `npm run build` and output directory `dist`.
2. Add the public build variables in Pages **Settings → Environment variables**: `VITE_ENABLE_MOCK_API=false`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and optionally `VITE_APP_NAME`.
3. Add the Pages production and preview callback URLs to Supabase Auth redirect URLs. Set the exact production origin in the Supabase Edge Function secret `APP_ORIGIN` and allow only the production hostname for live WordPress.
4. Configure Auth provider credentials and Edge Function secrets, deploy migrations and functions:

```sh
supabase link --project-ref <project-ref>
supabase db push
supabase functions deploy api
supabase functions deploy publish-worker
```

Cloudflare Pages serves `public/_redirects`, which rewrites direct route requests to the SPA entry point so workspace URLs can be reloaded. The GitHub workflow validates pull requests and default-branch builds with lint, Vitest, Chromium, and a production build. To deploy from GitHub Actions, configure the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` secrets and the `CLOUDFLARE_PAGES_PROJECT`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY` repository variables. Only default-branch pushes or manual runs can deploy.

## Verify

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Run SQL policy, quota, and circuit-breaker tests against the local Supabase database with `supabase test db`. Run browser workflows with `npx playwright install chromium` once, then `npm run test:e2e`. The provider and hosted browser tests use mocked responses. A live provider or WordPress smoke test requires the relevant credentials described above.

See [API contracts](API_CONTRACTS.md), [architecture](ARCHITECTURE.md), and [developer setup](DEVELOPER_SETUP.md) for existing project details.
