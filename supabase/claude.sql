-- For the Claude connector and Ask Claude. Run once in Supabase > SQL Editor, after reminders.sql. Safe to run again.
-- The first account made in this project is the owner. Only the owner can use these two features.
insert into public.ember_private (key, value)
  select 'owner', id::text from auth.users order by created_at limit 1
  on conflict (key) do nothing;
grant select, update on public.streaks to service_role;
