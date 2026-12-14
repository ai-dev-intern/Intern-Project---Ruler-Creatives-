# API contracts

The source of truth is [contracts.ts](src/services/api/contracts.ts), supported by [content.ts](src/types/content.ts). Adapter methods resolve with typed values and reject with `ServiceError` when request validation or infrastructure fails.

| Service           | Method and authenticated Edge API route | Input                               | Output                  |
| ----------------- | --------------------------------------- | ----------------------------------- | ----------------------- |
| AIService         | POST /ai/description                    | Draft, platform, action, style      | Editable description    |
| HelpService       | POST /help                              | FAQ question and recent messages    | FAQ-grounded answer     |
| ContentService    | PUT /content/:id                        | Draft                               | Draft                   |
| PlatformService   | GET /platforms                          | —                                   | Account[]               |
| PlatformService   | POST /platforms/wordpress               | Authorized WordPress site credentials | Account               |
| PlatformService   | DELETE /platforms/:id/connection        | Account ID in route                 | Account                 |
| DraftService      | GET /drafts                             | —                                   | Draft[]                 |
| DraftService      | POST /drafts                            | Draft                               | Draft                   |
| DraftService      | DELETE /drafts/:id                      | Draft ID in route                   | Empty                   |
| DraftService      | POST /drafts/:id/duplicate              | Draft ID in route                   | Draft                   |
| PublishingService | POST /approval                          | Explicit approval with draft        | Approval expiry         |
| PublishingService | POST /publishing                        | Approved PublishRequest             | PublishResult (publications, savedAsDraft) |
| PublishingService | GET /publishing/history                 | —                                   | Publication[]           |
| PublishingService | POST /publishing/:id/retry              | Confirmed failed publication        | Publication             |
| SchedulingService | POST /scheduling                        | Approved request with future ISO date | Publication[]         |
| SchedulingService | DELETE /scheduling/:id                  | Publication ID in route             | Publication             |
| AnalyticsService  | GET /analytics                          | —                                   | Analytics               |
| ReadinessService  | POST /readiness                         | platform, version, limit, audience  | Readiness               |

`GenerateRequest` uses the existing local deterministic template workflow and includes requested targets and per-platform settings. The authenticated description endpoint accepts optional `action` (`generate` or `refine`) and `style` (`normal` or `human`), defaulting to generate and normal. Help accepts a `message` up to 500 characters and optional `history` with up to four `{ role, text }` entries. Both AI endpoints try Groq first and share the server-side Gemini fallback and cooldown. `PublishRequest` includes the approved draft, platform-specific configuration, and LinkedIn character limit. Scheduling includes `scheduledFor` in ISO 8601 UTC. Approval is stored as a short-lived content hash and consumed once per destination.

Publication results have individual status, date, account ID, simulated marker, and optional error. LinkedIn/Reddit hosted results remain simulated. Ambiguous WordPress outcomes are surfaced as `Uncertain` and are excluded from automatic retry. Database RPCs atomically enforce approval, daily/monthly publication limits, and job claims. `processDue()` is local execution in mock mode; hosted due processing is performed by the protected Cron worker.

The simulator can return 400, 401, 408, 429, and 500, and separately models partial failure. The inspector summarizes arrays and text lengths, discards sensitive fields, and keeps its bounded request history in memory.

Draft payloads optionally include `poster` with an editable design and generated asset key. Post versions optionally include `posterAsset` with the generated PNG key. Existing draft endpoints carry those references. Authenticated Supabase Storage requests transfer image bytes under the account prefix in the private `poster-assets` bucket. Approval and scheduling include the version's PNG key in their existing content snapshot. LinkedIn scheduling remains simulated and WordPress uses the approved key for its featured image.
