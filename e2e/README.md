# Signed-in browser tests

These use DeckApp in a real browser as a signed-in person: build a deck, drag cards, save combos,
then reload or open a second browser to check that it all reached the account.

## On this computer

Needs Node 22 and Docker. Nothing here reaches the real site or its database.

```
cd deckbuilder-frontend && npm ci
cd ../e2e && npm ci && npx playwright install chromium
npm test
```

The tests start their own copy of everything and stop it at the end:

- **Database:** an empty one, built from this repository's migrations. It runs on Postgres with PostgREST in front, as on Supabase, so table rules and unique keys are checked too. A migration that can't run on an empty database fails the tests.
- **Sign-in and cards:** small stand-ins in `sample/`. There are a dozen real cards in `sample/cards.json`. A test that needs another one has to add it there.
- **Not covered:** real emails, live chat updates, uploads, Commander Spellbook and Scryfall themselves.

`npx playwright test -g "undo"` runs the tests with that word in their name. `npm run sample` starts only the sample data.

## On the real site

Use an account made for testing, never your own. The tests sign in as that account, and at the end delete the decks and combos they made. Each has a tag such as `e2e mydy4xbffec` in its name, so a leftover from a run that was cut short is easy to spot.

| Setting | What it is |
| --- | --- |
| `DECKAPP_URL` | `https://deckapp.pages.dev` |
| `DECKAPP_TEST_EMAIL` | the test account's email |
| `DECKAPP_TEST_PASSWORD` | its password |

With these set, `npm test` runs on the real site, one test at a time, and doesn't need Docker. Keep the password in the
environment's settings, not in a file here. Traces and reports are turned off in this mode because they would record it.
The first test can take a minute longer while the card server wakes up.

GitHub only runs the sample version.
