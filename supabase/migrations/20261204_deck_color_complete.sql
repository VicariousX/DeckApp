alter table public.decks
  add column if not exists color_identity text[] not null default '{}',
  add column if not exists colors_known boolean not null default false,
  add column if not exists completed_at timestamptz;

alter table public.deck_cards
  add column if not exists color_identity text[];

comment on column public.decks.color_identity is
  'WUBRG identity. The commanders when the deck has any, otherwise every card.';
comment on column public.decks.colors_known is
  'True after color_identity has been computed, including a colorless result.';
comment on column public.decks.completed_at is
  'Set when the owner marks the deck finished. Cleared when the card list changes, and can be set again.';
