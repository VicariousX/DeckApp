-- Who a mark is about: flying a creature has is no help to the others, and a card that only waits for
-- another Goblin isn't helped by any creature. Kept beside the marks, so none of them change.
-- Filled by supabase/mark_batches. Undo one list: delete from public.mark_scopes where batch = '<name>';
-- Safe to run more than once.
begin;

create table if not exists public.mark_scopes (
  oracle_id text not null,
  mechanic_id text not null references public.mechanics (id) on update cascade on delete cascade,
  side text not null check (side in ('cause', 'benefit')),
  -- A cause: itself, or taps (it taps and never untaps). A benefit: opponents, or the creature types it waits for.
  about text not null check (char_length(about) between 2 and 60 and (side = 'benefit' or about in ('itself', 'taps'))),
  batch text not null,
  created_at timestamptz not null default now(),
  primary key (oracle_id, mechanic_id, side)
);
alter table public.mark_scopes enable row level security;
revoke all on public.mark_scopes from anon, authenticated;
grant select on public.mark_scopes to anon, authenticated;
drop policy if exists "mark scopes readable" on public.mark_scopes;
create policy "mark scopes readable" on public.mark_scopes for select to anon, authenticated using (true);

commit;
