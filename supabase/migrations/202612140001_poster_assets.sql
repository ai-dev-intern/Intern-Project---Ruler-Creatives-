insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('poster-assets', 'poster-assets', false, 8388608, array['image/png', 'image/webp']);

-- Keep objects immutable so queued publications and duplicated drafts can share an asset.
create policy "Read owned poster assets"
on storage.objects for select to authenticated
using (bucket_id = 'poster-assets' and split_part(name, '/', 1) = (select auth.uid())::text);

create policy "Upload owned poster assets"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'poster-assets'
  and split_part(name, '/', 1) = (select auth.uid())::text
  and name ~ '^[0-9a-f-]{36}/[0-9a-f]{64}[.](png|webp)$'
);
