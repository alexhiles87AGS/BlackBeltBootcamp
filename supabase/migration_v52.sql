-- Access only via the server function after Supabase Auth verification.
create table public.bbb_whoop_pending (
 owner uuid primary key references auth.users(id) on delete cascade,
 nonce text unique not null, expires timestamptz not null,
 challenge text, code_box text
);
create table public.bbb_whoop_links (
 owner uuid primary key references auth.users(id) on delete cascade,
 token_box text not null, revision uuid not null default gen_random_uuid(),
 lease_until timestamptz not null default '-infinity'
);
alter table public.bbb_whoop_links enable row level security;
alter table public.bbb_whoop_pending enable row level security;
revoke all on public.bbb_whoop_links,public.bbb_whoop_pending from public,anon,authenticated;
grant select,insert,update,delete on public.bbb_whoop_links,public.bbb_whoop_pending to service_role;
