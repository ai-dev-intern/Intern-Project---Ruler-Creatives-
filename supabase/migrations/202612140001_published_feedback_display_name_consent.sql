alter table public.user_submissions
  add column published_display_name_consent boolean not null default false,
  add constraint published_feedback_display_name_requires_consent check (
    not published_display_name_consent
    or (kind = 'feedback' and dashboard_consent = true)
  );
