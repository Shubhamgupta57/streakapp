-- Run once in Supabase > SQL Editor. One row per user, readable only by that user.
create table public.streaks (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb not null,
  rev        integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table public.streaks enable row level security;
revoke all on public.streaks from anon, authenticated;
grant select, insert, update on public.streaks to authenticated;

create policy "read own"   on public.streaks for select to authenticated using ((select auth.uid()) = user_id);
create policy "insert own" on public.streaks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "update own" on public.streaks for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
