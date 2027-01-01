-- Cards that double death or enters triggers help the cards that have them.
-- Run as the database owner. Undo: select public.undo_mark_batch('2027-01-batch-11');
begin;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-11', id, 'own-death', 'add', 'cause', 'Doubles death triggers' from unnest(string_to_array('
644eeefd-e684-4ca8-8aef-a892ca130c07,
51780f71-bf60-4208-94ea-76fa84790fb6,
89eb4c39-35ae-405b-8af4-779880cb11c9,
5b3b5f6a-375e-4479-9384-a942eda83f9b', ',')) as part(raw), trim(both E' \n' from raw) as id
on conflict do nothing;
insert into public.mark_changes (batch, oracle_id, mechanic_id, action, relation, reason)
select '2027-01-batch-11', id, 'enters-ability', 'add', 'cause', 'Doubles enters triggers' from unnest(string_to_array('
76678885-3674-443d-b9a2-2a460cf6aac0,
95b53836-18aa-451a-992d-2a111deeeab2,
5ade11c0-41dd-4b6a-9f5b-c5903a3a0d7f,
4add809e-9caa-45ae-bb0d-4760a360b8e2,
f0bbcabf-29e7-4c7e-893f-86b64d3620a9,
cffb9b7f-d52c-43e0-a4a6-b06dea83eb53,
2e5675d3-3fb0-43b5-a65c-95aacbe48bf9,
5b3b5f6a-375e-4479-9384-a942eda83f9b', ',')) as part(raw), trim(both E' \n' from raw) as id
on conflict do nothing;
commit;
