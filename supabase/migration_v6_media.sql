-- Private beta only. Provision the empty private bucket with the Storage API.
-- Existing policies for other buckets remain in place.
begin;
do $$ begin
  if exists(select 1 from storage.buckets where id='exercise-library-private' and public is distinct from false)
    then raise exception 'Private media bucket must never be public'; end if;
end $$;

-- An explicit allow list prevents future app signups inheriting media access.
create table if not exists public.exercise_media_members(
  member_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.exercise_media_members enable row level security;
revoke all on public.exercise_media_members from public, anon, authenticated;
grant select on public.exercise_media_members to authenticated;
drop policy if exists own_media_membership on public.exercise_media_members;
create policy own_media_membership on public.exercise_media_members for select to authenticated
  using(member_id=(select auth.uid()));
drop policy if exists v6_guard on storage.objects;
create policy v6_guard on storage.objects as restrictive for all to authenticated using (
  bucket_id <> 'exercise-library-private' or
    (name ~ '^v1/([a-z0-9_-]{1,96}\.(mp4|jpg)|catalogue(61)?\.json)$' and
     exists(select 1 from public.exercise_media_members where member_id=(select auth.uid())))
) with check (bucket_id <> 'exercise-library-private');
drop policy if exists v6_no_delete on storage.objects;
create policy v6_no_delete on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'exercise-library-private');
drop policy if exists v6_no_anon on storage.objects;
create policy v6_no_anon on storage.objects as restrictive for all to anon
  using (bucket_id <> 'exercise-library-private') with check (bucket_id <> 'exercise-library-private');
drop policy if exists v6_member_read on storage.objects;
create policy v6_member_read on storage.objects for select to authenticated
  using (bucket_id='exercise-library-private' and exists(
    select 1 from public.exercise_media_members where member_id=(select auth.uid())
  ));
commit;
-- Add only licensed app members by auth.users.id. Never grant public access.
