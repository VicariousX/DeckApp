-- Overlay templates: only an admin (user_prefs.is_admin) can add, change or delete them.
-- Before this, any signed-in account could. Reading stays open to everyone.
-- Safe to run more than once.
drop policy if exists overlay_templates_write on public.overlay_templates;
create policy overlay_templates_write on public.overlay_templates
  for all to authenticated
  using (
    exists (select 1 from public.user_prefs p where p.user_id = (select auth.uid()) and p.is_admin)
  )
  with check (
    exists (select 1 from public.user_prefs p where p.user_id = (select auth.uid()) and p.is_admin)
  );
