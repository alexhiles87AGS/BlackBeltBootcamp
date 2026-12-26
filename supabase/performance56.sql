create table public.performance56 (
 athlete uuid not null references public.athlete_profiles(id) on delete cascade,
 id text not null check(length(id) between 1 and 100),
 kind text not null check(kind in ('activity','plan','goal','journal','feedback','award','review')),
 payload jsonb not null check(jsonb_typeof(payload)='object' and octet_length(payload::text)<524288),
 primary key(athlete,id)
);
alter table public.performance56 enable row level security;
revoke all on public.performance56 from public, anon, authenticated;
grant select,insert,update,delete on public.performance56 to authenticated;
create policy personal56 on public.performance56 for all to authenticated
 using (athlete=(select public.current_athlete_profile_id()) and kind in ('activity','plan','goal','journal','review'))
 with check (athlete=(select public.current_athlete_profile_id()) and kind in ('activity','plan','goal','journal','review'));
create policy staff56 on public.performance56 for all to authenticated
 using ((select public.is_app_admin()) and kind in ('goal','plan','feedback','award'))
 with check ((select public.is_app_admin()) and kind in ('goal','plan','feedback','award'));
create policy read56 on public.performance56 for select to authenticated
 using ((select public.is_app_admin()) or athlete=(select public.current_athlete_profile_id()));
