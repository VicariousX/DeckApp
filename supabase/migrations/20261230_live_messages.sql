-- Sends new chat messages to the app as they are written. Without this the app
-- only sees them when it asks again. Supabase checks the "messages readable" rule
-- for each person before sending, so only members of a chat receive its messages.
-- Written against the live database as it was on 2026-12-29. Safe to run twice.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;
