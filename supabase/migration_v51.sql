-- Run once after v5. Pair scores are computed from sessions, never supplied by a client.
begin;
create table public.bbb_pairs(
 code uuid primary key default gen_random_uuid(), monday date not null,
 host uuid not null references public.athlete_profiles on delete cascade,
 guest uuid references public.athlete_profiles on delete cascade,
 unique(host,monday),unique(guest,monday),check(host<>guest)
);
create table public.bbb_devices(
 athlete uuid primary key references public.athlete_profiles on delete cascade,
 token text unique not null,registered timestamptz not null default now()
);
create table public.bbb_alerts(
 session_id uuid primary key references public.training_sessions on delete cascade,
 athlete uuid not null references public.athlete_profiles on delete cascade,
 queued timestamptz not null default now(),attempts integer not null default 0,available timestamptz default now()
);
alter table public.bbb_pairs enable row level security;
alter table public.bbb_devices enable row level security;
alter table public.bbb_alerts enable row level security;
revoke all on public.bbb_pairs,public.bbb_devices,public.bbb_alerts from public,anon,authenticated;
create function public.bbb_pair(action text,invite text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare me uuid:=public.current_athlete_profile_id(); other uuid; d date:=(now() at time zone 'UTC')::date;
 w date:=date_trunc('week',d::timestamp)::date; pair public.bbb_pairs; result jsonb;
begin
 if me is null or auth.uid() is null then raise exception 'Profile required'; end if;
 perform pg_advisory_xact_lock(hashtext(me::text));
 select * into pair from public.bbb_pairs where monday=w and me in (host,guest) for update;
 if action='leave' then delete from public.bbb_pairs where code=pair.code;return null;end if;
 if pair.code is null then
 if action='create' then insert into public.bbb_pairs(monday,host) values(w,me) returning * into pair;
 elsif action='join' then
 update public.bbb_pairs set guest=me where monday=w and code::text=lower(invite) and guest is null and host<>me returning * into pair;
 if not found then raise exception 'Invalid invite';end if;
 else return null;end if;
 end if;
 other:=case when me=pair.host then pair.guest else pair.host end;
 select jsonb_build_object('code',case when other is null then pair.code end,'joined',other is not null,
 'days',count(distinct session_date) filter(where athlete_id=me and session_date>=w),
 'last',count(distinct session_date) filter(where athlete_id=me and session_date<w),
 'partner',count(distinct session_date) filter(where athlete_id=other and session_date>=w),
 'previous',count(distinct session_date) filter(where athlete_id=other and session_date<w))
 into result from public.training_sessions where athlete_id in (me,other) and status='completed' and session_date between w-7 and d;
 return result;
end $$;
create function public.bbb_device(device text,enabled boolean) returns void language plpgsql security definer set search_path='' as $$
declare me uuid:=public.current_athlete_profile_id();
begin
 if me is null or auth.uid() is null then raise exception 'Profile required'; end if;
 if enabled then
 if device !~ '^[a-f0-9]{32,254}$' then raise exception 'Invalid token';end if;
 delete from public.bbb_devices where token=device and athlete<>me;
 insert into public.bbb_devices(athlete,token) values(me,device)
 on conflict(athlete) do update set token=excluded.token,registered=now();
 else delete from public.bbb_devices where athlete=me;delete from public.bbb_alerts where athlete=me;end if;
end $$;
create function public.bbb_queue_assignment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='planned' and public.is_app_admin() and new.athlete_id is distinct from public.current_athlete_profile_id()
 and (tg_op='INSERT' or old.athlete_id is distinct from new.athlete_id or old.programme_id is distinct from new.programme_id)
 and exists(select 1 from public.bbb_devices where athlete=new.athlete_id) then
 insert into public.bbb_alerts(session_id,athlete) values(new.id,new.athlete_id)
 on conflict(session_id) do update set athlete=excluded.athlete,attempts=0,queued=now(),available=now();
 end if; return new;
end $$;
create trigger bbb_assignment after insert or update on public.training_sessions for each row execute function public.bbb_queue_assignment();
create function public.bbb_claim_alerts() returns table(id uuid,device text,attempt integer) language sql security definer set search_path='' as $$
 with batch as (select q.session_id,d.token from public.bbb_alerts q join public.bbb_devices d on d.athlete=q.athlete
 join public.training_sessions t on t.id=q.session_id and t.status='planned' and t.athlete_id=q.athlete
 where q.attempts<4 and q.available<=now() and q.queued>now()-interval '24 hours'
 order by q.queued limit 20 for update of q skip locked)
 update public.bbb_alerts q set attempts=q.attempts+1,available=now()+interval '5 minutes'
 from batch b where q.session_id=b.session_id returning q.session_id,b.token,q.attempts
$$;
revoke all on function public.bbb_pair(text,text),public.bbb_device(text,boolean),public.bbb_claim_alerts(),public.bbb_queue_assignment() from public,anon,authenticated;
grant execute on function public.bbb_pair(text,text),public.bbb_device(text,boolean) to authenticated;
grant execute on function public.bbb_claim_alerts() to service_role;
grant select,delete on public.bbb_alerts,public.bbb_devices to service_role;
commit;
