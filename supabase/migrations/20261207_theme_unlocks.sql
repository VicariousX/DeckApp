alter table public.profiles
  add column if not exists unlocked_themes text[] not null default '{arcane}';

comment on column public.profiles.unlocked_themes is
  'Theme ids this profile has unlocked. Arcane is the starter.';
