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
  v_count integer;
begin
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 1 or jsonb_array_length(p_entries) > 3 then
    raise exception 'Select one to three destinations' using errcode = '22023';
  end if;
  if p_publish_at < now() - interval '1 minute' then
    raise exception 'Publication time must be in the future' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':publications', 0));
  select count(*) into v_count from jsonb_array_elements(p_entries) as entry
    where not (coalesce((entry ->> 'simulated')::boolean, false) and entry ->> 'platform' <> 'wordpress');
  select count(*) into v_day_count from public.publishing_history
    where user_id = p_user_id
      and status <> 'cancelled'
      and not (simulated and platform <> 'wordpress')
      and (original_publication_at at time zone 'utc')::date = v_date;
  select count(*) into v_month_count from public.publishing_history
    where user_id = p_user_id
      and status <> 'cancelled'
      and not (simulated and platform <> 'wordpress')
      and date_trunc('month', original_publication_at at time zone 'utc')::date = v_month;
  if v_count > 0 and v_day_count + v_count > 3 then
    raise exception 'Daily publication limit reached (3 destinations)' using errcode = 'P0001';
  end if;
  if v_count > 0 and v_month_count + v_count > 30 then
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
  if v_count > 0 then
    insert into public.publication_usage_counters (user_id, usage_period, period_start, publications)
      values (p_user_id, 'day', v_date, v_count)
      on conflict (user_id, usage_period, period_start)
      do update set publications = public.publication_usage_counters.publications + excluded.publications;
    insert into public.publication_usage_counters (user_id, usage_period, period_start, publications)
      values (p_user_id, 'month', v_month, v_count)
      on conflict (user_id, usage_period, period_start)
      do update set publications = public.publication_usage_counters.publications + excluded.publications;
  end if;
end;
$$;

create or replace function public.cancel_publication_job(p_user_id uuid, p_history_id uuid)
returns public.publishing_history
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_history public.publishing_history%rowtype;
  v_job_id uuid;
  v_day date;
  v_month date;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':publications', 0));
  select * into v_history from public.publishing_history
    where id = p_history_id and user_id = p_user_id for update;
  if not found then raise exception 'Scheduled post not found' using errcode = 'P0002'; end if;
  if v_history.status <> 'scheduled' then
    raise exception 'Only pending scheduled posts can be cancelled' using errcode = 'P0001';
  end if;
  update public.scheduled_publication_jobs set status = 'cancelled', updated_at = now()
    where history_id = p_history_id and user_id = p_user_id and status = 'queued'
    returning id into v_job_id;
  if v_job_id is null then raise exception 'Scheduled post is already being processed' using errcode = 'P0001'; end if;
  update public.publishing_history set status = 'cancelled', updated_at = now()
    where id = p_history_id returning * into v_history;
  if not (v_history.simulated and v_history.platform <> 'wordpress') then
    v_day := (v_history.original_publication_at at time zone 'utc')::date;
    v_month := date_trunc('month', v_history.original_publication_at at time zone 'utc')::date;
    update public.publication_usage_counters set publications = greatest(0, publications - 1)
      where user_id = p_user_id and usage_period = 'day' and period_start = v_day;
    update public.publication_usage_counters set publications = greatest(0, publications - 1)
      where user_id = p_user_id and usage_period = 'month' and period_start = v_month;
  end if;
  return v_history;
end;
$$;

-- Reconcile stored counters with the same UTC periods and eligibility as the quota checks.
do $$
begin
  lock table public.publishing_history in share row exclusive mode;

  with real_publications as (
    select user_id, (original_publication_at at time zone 'utc')::date as publication_day
    from public.publishing_history
    where status <> 'cancelled' and not (simulated and platform <> 'wordpress')
  ),
  period_counts as (
    select user_id, 'day' as usage_period, publication_day as period_start, count(*)::integer as publications
    from real_publications group by user_id, publication_day
    union all
    select user_id, 'month', date_trunc('month', publication_day::timestamp)::date, count(*)::integer
    from real_publications group by user_id, date_trunc('month', publication_day::timestamp)::date
  ),
  corrected as (
    select counters.user_id, counters.usage_period, counters.period_start,
      coalesce(period_counts.publications, 0) as publications
    from public.publication_usage_counters as counters
    left join period_counts using (user_id, usage_period, period_start)
  )
  update public.publication_usage_counters as counters
  set publications = corrected.publications
  from corrected
  where (counters.user_id, counters.usage_period, counters.period_start)
      = (corrected.user_id, corrected.usage_period, corrected.period_start)
    and counters.publications is distinct from corrected.publications;
end;
$$;
