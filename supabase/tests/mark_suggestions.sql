-- Checks 20270105_mark_suggestions.sql on a throwaway local database, never the live one:
--   createdb suggestions && psql -v ON_ERROR_STOP=1 -d suggestions -f supabase/tests/mark_suggestions.sql
-- Run from the repository root. Prints "mark suggestions: all checks passed".
\set ON_ERROR_STOP 1
\ir mark_votes.sql
\ir ../migrations/20270105_mark_suggestions.sql
\ir ../migrations/20270105_mark_suggestions.sql

-- mark_votes.sql leaves the accounts 1 (the owner), 2, 4 and 5, and the helpers be, vote, expect and refused.
create function pg_temp.fresh() returns void language sql as $$
  delete from public.card_mechanic_marks;
  insert into public.card_mechanic_marks (id, oracle_id, mechanic_id, status, source, proposed_by) values
    ('a0000000-0000-0000-0000-000000000000', 'card', 'draw', 'locked', 'bot', null),
    ('b0000000-0000-0000-0000-000000000000', 'card', 'ramp', 'proposed', 'community', '00000000-0000-0000-0000-000000000002');
$$;
create function pg_temp.unvote(n int, mark text) returns void language plpgsql as $$
begin
  perform pg_temp.be(n);
  delete from public.card_mechanic_votes v where v.mark_id = (mark || '0000000-0000-0000-0000-000000000000')::uuid;
end $$;

-- One vote.
select pg_temp.fresh();
set role authenticated;
select pg_temp.vote(2, 'b', 'endorse');
select pg_temp.expect('your own vote doesn''t carry your suggestion', 'b', 'proposed 1 0');
select pg_temp.vote(4, 'b', 'endorse');
select pg_temp.expect('someone else''s does', 'b', 'accepted 2 0');
select pg_temp.unvote(4, 'b');
select pg_temp.expect('taken back, it waits again, and only that vote went', 'b', 'proposed 1 0');
select pg_temp.vote(4, 'b', 'flag');
select pg_temp.expect('one against turns it down', 'b', 'rejected 1 1');
select pg_temp.unvote(4, 'b');
select pg_temp.expect('that can be taken back too', 'b', 'proposed 1 0');
select pg_temp.vote(2, 'b', 'flag');
select pg_temp.expect('the one who suggested it withdraws it', 'b', 'rejected 0 1');

select pg_temp.vote(4, 'a', 'flag');
select pg_temp.expect('flagging a mark of the catalog only questions it', 'a', 'flagged 0 1');
select pg_temp.vote(5, 'a', 'endorse');
select pg_temp.expect('one vote keeps it', 'a', 'locked 1 1');
select pg_temp.vote(5, 'a', 'flag');
select pg_temp.expect('or removes it', 'a', 'rejected 0 2');
select pg_temp.unvote(5, 'a');
select pg_temp.unvote(4, 'a');
select pg_temp.expect('without votes it is as it was', 'a', 'locked 0 0');

-- The owner's answer stands.
reset role; select pg_temp.fresh(); set role authenticated;
select pg_temp.be(1);
update public.card_mechanic_marks set status = 'rejected', locked_by = auth.uid() where mechanic_id = 'draw';
update public.card_mechanic_marks set status = 'locked', locked_by = auth.uid() where mechanic_id = 'ramp';
select pg_temp.vote(4, 'a', 'endorse');
select pg_temp.vote(4, 'b', 'flag');
select pg_temp.expect('votes don''t bring back what the owner turned down', 'a', 'rejected 1 0');
select pg_temp.expect('nor remove what the owner locked', 'b', 'locked 0 1');
select pg_temp.be(1);
update public.card_mechanic_marks set status = 'accepted' where mechanic_id = 'ramp';
select pg_temp.vote(4, 'b', 'flag');
select pg_temp.expect('unlocked, a flag questions it', 'b', 'flagged 0 1');

-- More votes.
reset role; select pg_temp.fresh(); set role authenticated;
select pg_temp.be(4);
select pg_temp.refused('changing the number', 'select public.set_votes_needed(9)');
select pg_temp.refused('writing it directly', 'update public.mark_settings set votes_needed = 9');
select pg_temp.be(1);
select public.set_votes_needed(2);
select pg_temp.vote(4, 'b', 'endorse');
select pg_temp.expect('one of two', 'b', 'proposed 1 0');
select pg_temp.vote(4, 'a', 'flag');
select pg_temp.vote(5, 'a', 'flag');
select pg_temp.expect('a question and one of two', 'a', 'flagged 0 2');
select pg_temp.vote(5, 'b', 'flag');
select pg_temp.expect('one each way waits', 'b', 'flagged 1 1');
select pg_temp.vote(5, 'b', 'endorse');
select pg_temp.expect('two of two', 'b', 'accepted 2 0');
select pg_temp.be(1);
select public.set_votes_needed(1);
select pg_temp.expect('a lower number settles what has enough', 'a', 'rejected 0 2');
select pg_temp.expect('and leaves the rest', 'b', 'accepted 2 0');
do $$ begin
  begin perform public.set_votes_needed(0); exception when check_violation then return; end;
  raise exception 'zero votes was allowed';
end $$;
reset role;
select 'mark suggestions: all checks passed' as result;
