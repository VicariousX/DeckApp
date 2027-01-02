-- Cards a person took out of a suggested synergy. It changes that person's own suggestions at once, and
-- the owner reads the list to correct the card marks. No mark changes by itself.
-- Everyone can only see and change their own. Safe to run more than once.
begin;

create table if not exists public.suggestion_feedback (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The theme it was suggested in, or 'loop' for cards that help each other.
  theme text not null check (char_length(theme) between 1 and 80),
  oracle_id text not null check (char_length(oracle_id) between 1 and 64),
  side text not null check (side in ('cause', 'benefit', 'loop')),
  -- The cards it was put beside, by oracle id.
  beside text[] not null default '{}' check (cardinality(beside) <= 60),
  created_at timestamptz not null default now(),
  primary key (user_id, theme, oracle_id)
);

alter table public.suggestion_feedback enable row level security;
revoke all on public.suggestion_feedback from anon, authenticated;
grant select, insert, update, delete on public.suggestion_feedback to authenticated;
drop policy if exists "People manage their own suggestion feedback" on public.suggestion_feedback;
create policy "People manage their own suggestion feedback"
  on public.suggestion_feedback for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

commit;
