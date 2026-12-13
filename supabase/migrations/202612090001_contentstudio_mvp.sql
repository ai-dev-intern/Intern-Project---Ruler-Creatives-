create extension if not exists pgcrypto with schema extensions;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      new.raw_user_meta_data ->> 'user_name',
      new.raw_user_meta_data ->> 'preferred_username',
      ''
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table public.drafts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index drafts_user_updated_idx on public.drafts (user_id, updated_at desc);

create table public.connected_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform text not null check (platform in ('wordpress', 'linkedin', 'reddit')),
  name text not null,
  detail text not null default '',
  site_url text,
  connected boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, platform, site_url)
);
create index connected_accounts_user_idx on public.connected_accounts (user_id, platform);

create table public.provider_credentials (
  account_id uuid primary key references public.connected_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  credentials jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.publishing_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references public.connected_accounts(id) on delete set null,
  platform text not null check (platform in ('wordpress', 'linkedin', 'reddit')),
  title text not null,
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  status text not null check (status in ('queued', 'processing', 'scheduled', 'published', 'failed', 'uncertain', 'cancelled')),
  simulated boolean not null default false,
  original_publication_at timestamptz not null,
  scheduled_for timestamptz,
  published_at timestamptz,
  provider_post_id text,
  error text,
  retry_count integer not null default 0 check (retry_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index publishing_history_user_date_idx
  on public.publishing_history (user_id, original_publication_at desc);
create index publishing_history_user_status_idx
  on public.publishing_history (user_id, status, scheduled_for);

create table public.scheduled_publication_jobs (
  id uuid primary key default gen_random_uuid(),
  history_id uuid not null unique references public.publishing_history(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  run_at timestamptz not null,
  status text not null check (status in ('queued', 'processing', 'completed', 'failed', 'uncertain', 'cancelled')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  next_attempt_at timestamptz not null default now(),
  idempotency_key uuid not null default gen_random_uuid() unique,
  lease_started_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index scheduled_jobs_due_idx
  on public.scheduled_publication_jobs (run_at, next_attempt_at, created_at)
  where status = 'queued';
create index scheduled_jobs_user_idx on public.scheduled_publication_jobs (user_id, status);

create table public.usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null,
  generations integer not null default 0 check (generations between 0 and 3),
  help_messages integer not null default 0 check (help_messages between 0 and 5),
  tokens_reserved integer not null default 0 check (tokens_reserved >= 0),
  tokens_actual integer not null default 0 check (tokens_actual >= 0),
  primary key (user_id, usage_date)
);

create table public.app_usage_counters (
  usage_date date primary key,
  tokens_reserved integer not null default 0 check (tokens_reserved >= 0),
  tokens_actual integer not null default 0 check (tokens_actual >= 0)
);

create table public.publication_usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_period text not null check (usage_period in ('day', 'month')),
  period_start date not null,
  publications integer not null default 0 check (publications >= 0),
  primary key (user_id, usage_period, period_start)
);

alter table public.profiles enable row level security;
alter table public.drafts enable row level security;
alter table public.connected_accounts enable row level security;
alter table public.provider_credentials enable row level security;
alter table public.publishing_history enable row level security;
alter table public.scheduled_publication_jobs enable row level security;
alter table public.usage_counters enable row level security;
alter table public.app_usage_counters enable row level security;
alter table public.publication_usage_counters enable row level security;

create policy "Profiles are private to their owner"
  on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Drafts are private to their owner"
  on public.drafts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Accounts are private to their owner"
  on public.connected_accounts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "History is private to its owner"
  on public.publishing_history for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Jobs are private to their owner"
  on public.scheduled_publication_jobs for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Usage is private to its owner"
  on public.usage_counters for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Publication usage is private to its owner"
  on public.publication_usage_counters for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.provider_credentials, public.app_usage_counters from anon, authenticated;
grant select, insert, update, delete on public.profiles, public.drafts to authenticated;
grant select on public.connected_accounts, public.publishing_history,
  public.scheduled_publication_jobs, public.usage_counters,
  public.publication_usage_counters to authenticated;
grant all on all tables in schema public to service_role;

create or replace function public.reserve_ai_usage(
  p_user_id uuid,
  p_kind text,
  p_estimated_tokens integer
)
returns date
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'utc')::date;
  v_user public.usage_counters%rowtype;
  v_app public.app_usage_counters%rowtype;
  v_cap integer;
begin
  if p_kind not in ('generation', 'help') or p_estimated_tokens < 1 or p_estimated_tokens > 6000 then
    raise exception 'Invalid AI reservation' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || v_day::text, 0));
  insert into public.usage_counters (user_id, usage_date) values (p_user_id, v_day)
    on conflict do nothing;
  select * into v_user from public.usage_counters
    where user_id = p_user_id and usage_date = v_day for update;
  insert into public.app_usage_counters (usage_date) values (v_day) on conflict do nothing;
  select * into v_app from public.app_usage_counters where usage_date = v_day for update;
  v_cap := case when p_kind = 'generation' then 3 else 5 end;
  if (case when p_kind = 'generation' then v_user.generations else v_user.help_messages end) >= v_cap then
    raise exception 'Daily % quota reached', p_kind using errcode = 'P0001';
  end if;
  if v_app.tokens_reserved + v_app.tokens_actual + p_estimated_tokens > 150000 then
    raise exception 'Shared daily Groq token budget is exhausted' using errcode = 'P0001';
  end if;
  update public.usage_counters set
    generations = generations + case when p_kind = 'generation' then 1 else 0 end,
    help_messages = help_messages + case when p_kind = 'help' then 1 else 0 end,
    tokens_reserved = tokens_reserved + p_estimated_tokens
  where user_id = p_user_id and usage_date = v_day;
  update public.app_usage_counters
    set tokens_reserved = tokens_reserved + p_estimated_tokens
    where usage_date = v_day;
  return v_day;
end;
$$;

create or replace function public.reconcile_ai_usage(
  p_user_id uuid,
  p_usage_date date,
  p_estimated_tokens integer,
  p_actual_tokens integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_actual_tokens < 0 or p_actual_tokens > 6000 then
    raise exception 'Invalid actual token count' using errcode = '22023';
  end if;
  update public.usage_counters set
    tokens_reserved = greatest(0, tokens_reserved - p_estimated_tokens),
    tokens_actual = tokens_actual + p_actual_tokens
  where user_id = p_user_id and usage_date = p_usage_date;
  update public.app_usage_counters set
    tokens_reserved = greatest(0, tokens_reserved - p_estimated_tokens),
    tokens_actual = tokens_actual + p_actual_tokens
  where usage_date = p_usage_date;
end;
$$;

create or replace function public.create_publication_batch(
  p_user_id uuid,
  p_entries jsonb,
  p_publish_at timestamptz
)
returns setof public.publishing_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entry jsonb;
  v_date date := (p_publish_at at time zone 'utc')::date;
  v_month date := date_trunc('month', p_publish_at at time zone 'utc')::date;
  v_day_count integer;
  v_month_count integer;
  v_status text;
  v_history public.publishing_history%rowtype;
begin
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 1 or jsonb_array_length(p_entries) > 3 then
    raise exception 'Select one to three destinations' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':publications', 0));
  select count(*) into v_day_count from public.publishing_history
    where user_id = p_user_id
      and status <> 'cancelled'
      and (original_publication_at at time zone 'utc')::date = v_date;
  select count(*) into v_month_count from public.publishing_history
    where user_id = p_user_id
      and status <> 'cancelled'
      and date_trunc('month', original_publication_at at time zone 'utc')::date = v_month;
  if v_day_count + jsonb_array_length(p_entries) > 3 then
    raise exception 'Daily publication limit reached (3 destinations)' using errcode = 'P0001';
  end if;
  if v_month_count + jsonb_array_length(p_entries) > 30 then
    raise exception 'Monthly publication limit reached (30 destinations)' using errcode = 'P0001';
  end if;
  v_status := case when p_publish_at > now() then 'scheduled' else 'queued' end;
  for v_entry in select value from jsonb_array_elements(p_entries)
  loop
    insert into public.publishing_history (
      user_id, account_id, platform, title, content, status, simulated,
      original_publication_at, scheduled_for
    ) values (
      p_user_id,
      nullif(v_entry ->> 'account_id', '')::uuid,
      v_entry ->> 'platform',
      left(coalesce(v_entry ->> 'title', 'Untitled post'), 200),
      coalesce(v_entry -> 'content', '{}'::jsonb),
      v_status,
      coalesce((v_entry ->> 'simulated')::boolean, false),
      p_publish_at,
      case when v_status = 'scheduled' then p_publish_at else null end
    ) returning * into v_history;
    insert into public.scheduled_publication_jobs (
      history_id, user_id, run_at, status, next_attempt_at
    ) values (
      v_history.id, p_user_id, p_publish_at, 'queued', p_publish_at
    );
    return next v_history;
  end loop;
end;
$$;

create or replace function public.claim_due_publication_jobs(p_limit integer default 20)
returns table(job_id uuid, history_id uuid, user_id uuid, attempts integer, idempotency_key uuid)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select j.id
    from public.scheduled_publication_jobs j
    where j.status = 'queued'
      and j.run_at <= now()
      and j.next_attempt_at <= now()
      and j.attempts < 5
    order by j.run_at, j.created_at
    for update skip locked
    limit greatest(1, least(p_limit, 50))
  )
  update public.scheduled_publication_jobs j
    set status = 'processing', attempts = j.attempts + 1,
        lease_started_at = now(), updated_at = now()
    from due where j.id = due.id
  returning j.id, j.history_id, j.user_id, j.attempts, j.idempotency_key;
$$;

revoke all on function public.reserve_ai_usage(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.reconcile_ai_usage(uuid, date, integer, integer) from public, anon, authenticated;
revoke all on function public.create_publication_batch(uuid, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.claim_due_publication_jobs(integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, text, integer) to service_role;
grant execute on function public.reconcile_ai_usage(uuid, date, integer, integer) to service_role;
grant execute on function public.create_publication_batch(uuid, jsonb, timestamptz) to service_role;
grant execute on function public.claim_due_publication_jobs(integer) to service_role;
