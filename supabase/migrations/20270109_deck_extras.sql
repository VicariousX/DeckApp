-- Keeps a deck's restore history, its branch link and its tokens with the account.
-- Until now they were only in the browser. Adds two tables and changes none.
-- Only the deck's owner can read or write them, also when the deck is public.

create table if not exists public.deck_extras (
  deck_id uuid primary key references public.decks (id) on delete cascade,
  -- The deck this one was branched from.
  parent_id uuid references public.decks (id) on delete set null,
  -- Null until the deck's tokens have been saved once.
  tokens jsonb check (tokens is null or jsonb_typeof(tokens) = 'array'),
  check (parent_id <> deck_id)
);
create index if not exists deck_extras_parent_id_idx on public.deck_extras (parent_id);

create table if not exists public.deck_history (
  deck_id uuid not null references public.decks (id) on delete cascade,
  at timestamptz not null,
  label text not null default '',
  cards jsonb not null check (jsonb_typeof(cards) = 'array'),
  primary key (deck_id, at)
);

alter table public.deck_extras enable row level security;
alter table public.deck_history enable row level security;

drop policy if exists "Owners manage deck extras" on public.deck_extras;
create policy "Owners manage deck extras"
  on public.deck_extras for all to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = auth.uid()));

drop policy if exists "Owners manage deck history" on public.deck_history;
create policy "Owners manage deck history"
  on public.deck_history for all to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = auth.uid()))
  with check (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = auth.uid()));

revoke all on public.deck_extras, public.deck_history from anon;
grant select, insert, update, delete on public.deck_extras, public.deck_history to authenticated;

-- A deck keeps its 12 newest versions, as the app always has.
create or replace function public.trim_deck_history()
returns trigger language plpgsql set search_path = '' as $$
begin
  delete from public.deck_history h
  where h.deck_id in (select distinct n.deck_id from new_rows n)
    and h.at < (
      select min(k.at) from (
        select x.at from public.deck_history x
        where x.deck_id = h.deck_id order by x.at desc limit 12
      ) k
    );
  return null;
end $$;

drop trigger if exists deck_history_trim on public.deck_history;
create trigger deck_history_trim
  after insert on public.deck_history
  referencing new table as new_rows
  for each statement execute function public.trim_deck_history();
