alter table public.user_prefs
  add column if not exists card_feed jsonb not null default '{}'::jsonb;
