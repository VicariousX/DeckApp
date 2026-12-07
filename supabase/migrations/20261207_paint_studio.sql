-- Paint styles, balance, rotation, and the peek preference follow the profile.
alter table public.user_prefs
  add column if not exists paint_studio jsonb not null default '{}'::jsonb;
