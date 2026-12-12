create extension if not exists pgtap with schema extensions;
begin;
select plan(12);
insert into auth.users (id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values
  ('00000000-0000-4000-8000-000000000301', 'authenticated', 'authenticated', 'publisher@test.invalid', '', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000302', 'authenticated', 'authenticated', 'quota@test.invalid', '', now(), now(), now());
set local role service_role;

select public.record_publication_approval(
  '00000000-0000-4000-8000-000000000301',
  '00000000-0000-4000-8000-000000000501',
  jsonb_build_array(jsonb_build_object('platform', 'linkedin', 'content_hash', repeat('a', 64)))
);
select is(
  (select count(*)::int from public.create_publication_batch(
    '00000000-0000-4000-8000-000000000301',
    '[{"platform":"linkedin","title":"Preview","content":{"version":{"body":"test"},"draft_id":"00000000-0000-4000-8000-000000000501","content_hash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},"simulated":true}]',
    now() - interval '1 second'
  )),
  1,
  'publication creates one history row and one job'
);
select is((select count(*)::int from public.scheduled_publication_jobs), 1, 'job is persisted exactly once');
select is((select count(*)::int from public.claim_due_publication_jobs(5)), 1, 'worker claims due job once');
select is((select count(*)::int from public.claim_due_publication_jobs(5)), 0, 'concurrent/repeated claim cannot claim processing job');
select public.finish_publication_job(
  (select id from public.scheduled_publication_jobs limit 1),
  'uncertain',
  'ambiguous mock response',
  null
);
select throws_ok(
  $$select public.retry_publication_job('00000000-0000-4000-8000-000000000301', (select id from public.publishing_history limit 1))$$,
  'P0001',
  null,
  'uncertain publication cannot be retried and duplicated blindly'
);
select throws_ok(
  $$select * from public.create_publication_batch(
    '00000000-0000-4000-8000-000000000301',
    '[{"platform":"linkedin","title":"Replay","content":{"version":{"body":"test"},"draft_id":"00000000-0000-4000-8000-000000000501","content_hash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"},"simulated":true}]',
    now() + interval '2 days'
  )$$,
  '42501',
  null,
  'approval is consumed and cannot be replayed'
);
-- Use fixed UTC offsets within next month for daily and monthly quota fixtures.
create function pg_temp.quota_date(day_offset integer)
returns timestamptz language sql as $$
  select (date_trunc('month', now() at time zone 'utc') + interval '1 month'
    + day_offset * interval '1 day') at time zone 'utc';
$$;

create function pg_temp.quota_entry(fixture integer, destination text, simulated boolean)
returns jsonb language plpgsql as $$
declare
  draft_id uuid := ('00000000-0000-4000-8000-' || lpad((600 + fixture)::text, 12, '0'))::uuid;
  hash text := lpad(to_hex(fixture), 64, '0');
begin
  perform public.record_publication_approval(
    '00000000-0000-4000-8000-000000000302', draft_id,
    jsonb_build_array(jsonb_build_object('platform', destination, 'content_hash', hash))
  );
  return jsonb_build_object(
    'platform', destination, 'simulated', simulated, 'title', 'Quota fixture',
    'content', jsonb_build_object('draft_id', draft_id, 'content_hash', hash)
  );
end;
$$;

-- Seed 30 legacy social simulations, including three on the first test day.
insert into public.publishing_history (
  user_id, platform, title, content, status, simulated, original_publication_at
)
select '00000000-0000-4000-8000-000000000302', entry ->> 'platform', entry ->> 'title',
  entry -> 'content', 'published', true, pg_temp.quota_date(i / 3)
from generate_series(0, 29) as series(i)
cross join lateral pg_temp.quota_entry(i, 'linkedin', true) as fixture(entry);

select is(
  (select count(*)::integer from public.create_publication_batch(
    '00000000-0000-4000-8000-000000000302',
    jsonb_build_array(
      pg_temp.quota_entry(30, 'wordpress', false),
      pg_temp.quota_entry(31, 'reddit', true),
      pg_temp.quota_entry(32, 'wordpress', false)
    ),
    pg_temp.quota_date(0)
  )),
  3,
  'real publications fit despite legacy simulations on the same day and month'
);
select is(
  (select publications from public.publication_usage_counters
    where user_id = '00000000-0000-4000-8000-000000000302' and usage_period = 'day'
      and period_start = (pg_temp.quota_date(0) at time zone 'utc')::date),
  2,
  'a mixed batch increments the daily counter for real publications only'
);
select public.cancel_publication_job(
  '00000000-0000-4000-8000-000000000302',
  (select id from public.publishing_history where platform = 'reddit' and status = 'scheduled' limit 1)
);
select is(
  (select publications from public.publication_usage_counters
    where user_id = '00000000-0000-4000-8000-000000000302' and usage_period = 'month'
      and period_start = (pg_temp.quota_date(0) at time zone 'utc')::date),
  2,
  'cancelling a simulation leaves the monthly counter unchanged'
);
select is(
  (select count(*)::integer from public.create_publication_batch(
    '00000000-0000-4000-8000-000000000302',
    jsonb_build_array(pg_temp.quota_entry(33, 'wordpress', false)), pg_temp.quota_date(0)
  )),
  1,
  'the third real destination still fits'
);
select throws_ok(
  $$select * from public.create_publication_batch(
    '00000000-0000-4000-8000-000000000302',
    jsonb_build_array(pg_temp.quota_entry(34, 'wordpress', false)), pg_temp.quota_date(0)
  )$$,
  'P0001', 'Daily publication limit reached (3 destinations)',
  'the fourth real destination on the same day is rejected'
);

-- Fill the remaining 27 real monthly slots on nine other days.
insert into public.publishing_history (
  user_id, platform, title, content, status, original_publication_at
)
select '00000000-0000-4000-8000-000000000302', 'wordpress', entry ->> 'title',
  entry -> 'content', 'published', pg_temp.quota_date(1 + i / 3)
from generate_series(0, 26) as series(i)
cross join lateral pg_temp.quota_entry(100 + i, 'wordpress', false) as fixture(entry);

select throws_ok(
  $$select * from public.create_publication_batch(
    '00000000-0000-4000-8000-000000000302',
    jsonb_build_array(pg_temp.quota_entry(200, 'wordpress', false)), pg_temp.quota_date(15)
  )$$,
  'P0001', 'Monthly publication limit reached (30 destinations)',
  'the 31st real destination in the same month is rejected'
);
select * from finish();
rollback;
