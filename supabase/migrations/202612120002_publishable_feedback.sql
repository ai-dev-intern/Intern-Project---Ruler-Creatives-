alter table public.user_submissions
  add column dashboard_consent boolean not null default false,
  add column published_at timestamptz,
  add column published_by uuid references auth.users(id) on delete set null;

alter table public.user_submissions
  drop constraint user_submission_payload_check,
  add constraint user_submission_payload_check check (
    (kind = 'feedback' and rating is not null and rating between 1 and 5 and issue is null and length(trim(description)) between 5 and 2000)
    or
    (kind = 'complaint' and rating is null and issue is not null and issue in ('Publishing', 'Account access', 'Content', 'Other') and length(trim(description)) between 10 and 5000)
  );

alter table public.user_submissions
  add constraint published_feedback_requires_consent check (
    (published_at is null and published_by is null)
    or
    (published_at is not null and kind = 'feedback' and dashboard_consent = true and published_by is not null)
  );

create index user_submissions_published_feedback_idx
  on public.user_submissions (published_at desc)
  where kind = 'feedback' and dashboard_consent = true and published_at is not null;
