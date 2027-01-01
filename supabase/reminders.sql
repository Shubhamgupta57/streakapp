-- Daily reminder. Run once in Supabase > SQL Editor, after supabase.sql. Safe to run again.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- One row per phone. Only its owner can see or change it.
create table if not exists public.reminders (
  endpoint   text primary key check (endpoint like 'https://%' and length(endpoint) < 1000),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  remind_at  time not null default '21:00',
  tz         text not null default 'Asia/Kolkata',
  summary    jsonb not null default '{}',  -- what is left today, written by the app
  last_sent  date
);
-- The morning practice reminder. Empty means off.
alter table public.reminders add column if not exists practice_at time, add column if not exists practice_sent date;
alter table public.reminders enable row level security;
revoke all on public.reminders from anon, authenticated;
grant select, insert, update, delete on public.reminders to authenticated;
grant all on public.reminders to service_role;
drop policy if exists "own reminders" on public.reminders;
create policy "own reminders" on public.reminders for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- A wrong time zone would stop every reminder, so refuse it here.
create or replace function public.ember_check_tz() returns trigger language plpgsql set search_path = '' as $$
begin perform now() at time zone new.tz; return new; end $$;
drop trigger if exists ember_check_tz on public.reminders;
create trigger ember_check_tz before insert or update of tz on public.reminders
  for each row execute function public.ember_check_tz();

-- Keys the function needs. Created here, readable by the server only.
create table if not exists public.ember_private (key text primary key, value text not null);
alter table public.ember_private enable row level security;
revoke all on public.ember_private from anon, authenticated;
grant all on public.ember_private to service_role;
insert into public.ember_private values ('cron_key', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict do nothing;

-- Due = past its time today, by less than two hours, and not sent yet today.
create or replace function public.ember_due(r public.reminders) returns boolean language sql stable set search_path = '' as $$
  select l >= date_trunc('day', l) + r.remind_at
     and l <  date_trunc('day', l) + r.remind_at + interval '2 hours'
     and (r.last_sent is null or r.last_sent < l::date)
  from (select now() at time zone r.tz as l) t $$;
create or replace function public.ember_claim_due() returns setof public.reminders
language sql security definer set search_path = '' as $$
  update public.reminders r set last_sent = (now() at time zone r.tz)::date where public.ember_due(r) returning r.* $$;
revoke execute on function public.ember_claim_due() from public, anon, authenticated;
revoke execute on function public.ember_due(public.reminders) from public, anon, authenticated;
grant execute on function public.ember_claim_due() to service_role;

create or replace function public.ember_practice_due(r public.reminders) returns boolean language sql stable set search_path = '' as $$
  select r.practice_at is not null
     and l >= date_trunc('day', l) + r.practice_at
     and l <  date_trunc('day', l) + r.practice_at + interval '2 hours'
     and (r.practice_sent is null or r.practice_sent < l::date)
  from (select now() at time zone r.tz as l) t $$;
create or replace function public.ember_claim_practice() returns setof public.reminders
language sql security definer set search_path = '' as $$
  update public.reminders r set practice_sent = (now() at time zone r.tz)::date where public.ember_practice_due(r) returning r.* $$;
revoke execute on function public.ember_claim_practice() from public, anon, authenticated;
revoke execute on function public.ember_practice_due(public.reminders) from public, anon, authenticated;
grant execute on function public.ember_claim_practice() to service_role;
notify pgrst, 'reload schema';

-- Every 5 minutes, and only when someone is due, ask the function to send.
select cron.schedule('ember-reminders', '*/5 * * * *', $$
  select net.http_post(
    url     := 'https://jxomaqrihkurjeovtgiy.supabase.co/functions/v1/ember',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'x-ember-key', (select value from public.ember_private where key = 'cron_key')),
    body    := '{"do":"remind"}'::jsonb)
  where exists (select 1 from public.reminders r where public.ember_due(r) or public.ember_practice_due(r)) $$);
