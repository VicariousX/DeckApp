-- "Untaps itself" now also covers creatures that untap when something happens, not only for a cost.
-- Cards' own marks are changed separately, in supabase/mark_batches/2027-01-batch-17.sql, and can be undone.
-- Safe to run more than once. It leaves the hint alone if the owner has reworded it since.
update public.mechanics
set hint = 'Can untap itself more than once a turn, or by paying for it'
where id = 'self-untap' and hint = 'Has an ability that untaps it, for a cost';
