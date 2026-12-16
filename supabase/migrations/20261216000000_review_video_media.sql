alter table public.reviews
  add column if not exists video_path text;

grant insert (author_name, rating, comment, photo_path, video_path, status)
  on table public.reviews to anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('review-videos', 'review-videos', true, 20971520, array['video/mp4', 'video/webm'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Visitors can upload review videos" on storage.objects;
create policy "Visitors can upload review videos"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'review-videos'
    and name ~ '^[0-9a-f-]{36}\.(mp4|webm)$'
  );

drop policy if exists "Admins can delete review videos" on storage.objects;
create policy "Admins can delete review videos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'review-videos' and (select public.is_admin()));
