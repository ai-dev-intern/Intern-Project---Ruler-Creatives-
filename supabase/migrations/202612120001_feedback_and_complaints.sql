create table public.user_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('feedback', 'complaint')),
  rating integer,
  issue text,
  description text not null check (length(trim(description)) between 0 and 5000),
  contact_name text check (contact_name is null or length(contact_name) <= 100),
  contact_email text check (contact_email is null or length(contact_email) <= 254),
  created_at timestamptz not null default now(),
  constraint user_submission_payload_check check (
    (kind = 'feedback' and rating between 1 and 5 and issue is null and length(trim(description)) between 5 and 2000)
    or
    (kind = 'complaint' and rating is null and issue in ('Publishing', 'Account access', 'Content', 'Other') and length(trim(description)) between 10 and 5000)
  )
);

create index user_submissions_owner_created_idx
  on public.user_submissions (user_id, created_at desc);

alter table public.user_submissions enable row level security;
create policy "Users can submit feedback and complaints"
  on public.user_submissions for insert to authenticated
  with check (user_id = (select auth.uid()));
revoke all on public.user_submissions from anon, authenticated;
grant insert on public.user_submissions to authenticated;
grant all on public.user_submissions to service_role;
