# The mark checker

Reads a card's rules text and says which marks it should have, and why. No network and no AI: only wording rules.

- `rules.ts`: the wording rules. `has` gives a mark for a pattern, `custom` for a function, `lacks` says a mark doesn't fit.
- `keywords.ts`: which marks a printed keyword stands for.
- `mana.ts`: Ramp, Conditional ramp and Mana fixing. Ramp is extra mana without a condition.
- `check.ts`: compares what the rules say with the marks a card has. Marks people made are never suggested for a change.
- `trust.ts`: how often each rule agreed with the marks on every card. Generated, don't edit.

A rule under 85% agreement suggests nothing, one from 85% asks for a look, and one from 97% (on 20 cards or more) can be
approved in bulk, on cards that were never checked. The numbers flatter the rules a little, since earlier versions
of the same rules made many of the marks. `KNOWN_GAPS` in `check.ts` lists rules whose cards were mostly unmarked,
where a low number says nothing.

## After changing a rule

Measure again, or a new rule only ever asks for a look:

1. Make a folder with `cards.json`, a list of `CheckCard` (see `text.ts`; page through `/api/scryfall?q=mv>=0&page=1`
   and use `fromScryfall`), and `marks.json`, a list of `[oracle_id, mechanic_id, relation]` from `card_mechanic_marks`.
2. `MARK_DATA=/that/folder npx vitest run scripts/measure-mark-rules.test.ts` writes `trust.ts`.
3. Read the differences in `trust.ts`: a rule whose number fell has probably become too wide.

A wrong suggestion on a single card needs no rule: "Not right" on the check page remembers it (`mark_decisions`).
