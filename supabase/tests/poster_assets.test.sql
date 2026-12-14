create extension if not exists pgtap with schema extensions;
begin;
select plan(6);

select is((select public from storage.buckets where id = 'poster-assets'), false, 'poster bucket is private');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000101';
select lives_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('poster-assets', '00000000-0000-4000-8000-000000000101/' || repeat('a', 64) || '.png')$$,
  'owner can store an immutable PNG'
);
select is((select count(*)::int from storage.objects where bucket_id = 'poster-assets'), 1, 'owner can read the PNG');
with updated as (update storage.objects set name = name where bucket_id = 'poster-assets' returning id)
select is(
  (select count(*)::int from updated),
  0,
  'owners cannot replace assets that may be referenced by queued jobs'
);

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000102';
select is((select count(*)::int from storage.objects where bucket_id = 'poster-assets'), 0, 'another user cannot read the PNG');
select throws_ok(
  $$insert into storage.objects (bucket_id, name)
    values ('poster-assets', '00000000-0000-4000-8000-000000000101/' || repeat('b', 64) || '.png')$$,
  '42501',
  null,
  'another user cannot write to the owner prefix'
);
select * from finish();
rollback;
