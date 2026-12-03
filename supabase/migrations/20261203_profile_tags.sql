-- Tags that belong to the player, copied into every deck they own.
-- A tag created inside one deck stays on that deck and has no profile_tag_id.

create table if not exists public.profile_tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  color text not null default '#888888',
  created_at timestamptz not null default timezone('utc'::text, now()),
  constraint profile_tags_unique_name unique (user_id, name)
);

create index if not exists profile_tags_user_id_idx on public.profile_tags (user_id);

alter table public.profile_tags enable row level security;

drop policy if exists "Users manage own profile tags" on public.profile_tags;
create policy "Users manage own profile tags"
  on public.profile_tags for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on table public.profile_tags to authenticated;

alter table public.deck_tags
  add column if not exists profile_tag_id uuid references public.profile_tags (id) on delete cascade;

create unique index if not exists deck_tags_profile_tag_idx
  on public.deck_tags (deck_id, profile_tag_id)
  where profile_tag_id is not null;
