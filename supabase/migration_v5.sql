-- Additive. Apply after V4.3, before the V5 client.
begin;
create table public.athlete_activity (
 id uuid primary key,
 athlete_id uuid not null references public.athlete_profiles(id) on delete restrict,
 author uuid not null default auth.uid(),
 kind text not null check(kind in ('Coach','Request','Technique','Goal','Achieved','Journal','Grading','Competition','Setup')),
 title text not null check(length(trim(title)) between 1 and 180),
 detail text not null default '' check(length(detail)<=2000),
 link text check(link is null or (length(link)<=1024 and link like 'https://%')),
 session_id uuid references public.training_sessions(id) on delete set null,
 created_at timestamptz not null default now()
);
create index activity_by_athlete on public.athlete_activity(athlete_id,created_at desc);
alter table public.athlete_activity enable row level security;
revoke all on public.athlete_activity from public,anon,authenticated;
grant select,delete on public.athlete_activity to authenticated;
grant insert(id,athlete_id,kind,title,detail,link,session_id) on public.athlete_activity to authenticated;
create policy read_activity on public.athlete_activity for select to authenticated
 using(public.is_app_admin() or athlete_id=public.current_athlete_profile_id());
create policy add_activity on public.athlete_activity for insert to authenticated
 with check(author=(select auth.uid()) and (public.is_app_admin() or
 (athlete_id=public.current_athlete_profile_id() and kind not in ('Coach','Setup') and link is null))
 and (session_id is null or exists(select 1 from public.training_sessions t where t.id=athlete_activity.session_id and t.athlete_id=athlete_activity.athlete_id)));
create policy remove_activity on public.athlete_activity for delete to authenticated
 using(author=(select auth.uid()) and (public.is_app_admin() or athlete_id=public.current_athlete_profile_id()));
commit;
