-- Deck folders and list-mode columns follow the user, not the browser.
alter table public.user_prefs
  add column if not exists deck_folders jsonb not null default '[]'::jsonb;

alter table public.user_prefs
  add column if not exists deck_folder_assignments jsonb not null default '{}'::jsonb;

alter table public.user_prefs
  add column if not exists list_layouts jsonb not null default '{}'::jsonb;
