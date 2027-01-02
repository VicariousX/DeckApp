# Supabase setup (DeckApp)

**Project:** DeckApp (`azwbntxmgriswgucqwji`)  
**Region:** us-west-2  

## Status (applied via Composio)

| Object | Status |
|--------|--------|
| `public.user_card_art` | Applied + RLS + grants |
| Storage bucket `card-art` | Public read, 5 MB, png/jpeg/webp/gif |
| Storage RLS | Write only under `{auth.uid()}/...` |

## App env

Frontend `.env.local`:

```
VITE_SUPABASE_URL=https://azwbntxmgriswgucqwji.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable key from dashboard>
```

Never put the service role key in the frontend.

## Data model

- **Scryfall** = rules text, names, default art. Do not copy the card corpus into Postgres.
- **`card_mechanic_marks`** keyed by `oracle_id`. Community rows and bot rows (`source = 'bot'`, `status = 'locked'`) share this table.
- **`mechanics`** and **`mechanic_families`** are the mark catalog. The owner edits them in the app under Search, Marks; everyone reads them. `lib/mechanics/catalog.ts` is the starting copy, and the database wins. Don't re-run the older catalog migrations, which would undo those edits. Check with `supabase/tests/mark_catalog.sql`.
- **`card_mechanic_votes`** holds one endorse or flag per person per mark. A trigger keeps the mark's totals and status in step. A suggested or flagged mark waits until it leads by `mark_settings.votes_needed` votes, not counting whoever raised it. The owner (`user_prefs.is_admin`) settles one at once, and that stands (`locked_by`). Check with `supabase/tests/mark_suggestions.sql`.
- **`deck_extras`** (branch link and tokens, one row per deck) and **`deck_history`** (restore points, the 12 newest per deck) can only be read by the deck's owner. The browser keeps what it could not save yet and sends it on the next visit. Check with `supabase/tests/deck_extras.sql`.
- **`suggestion_feedback`** (cards a person took out of a suggested synergy, and with `apart:` before the theme, pairs in it that don't go together: the card doesn't help the ones in `beside`) can only be read and changed by that person. The browser keeps what it could not save yet. It changes no mark by itself: the weekly upkeep reads it and lists corrections for the owner.
- **`bot_set_jobs`** tracks which sets the mechanic bot has queued. The bot pages cards through the DeckApp API, not the UI.
- **`oracle_id`** (uuid) groups printings of the same card
- **`user_card_art`** per user + oracle:
  - `preferred_scryfall_id` — pin a printing's art
  - `custom_front_path` / `custom_back_path` — objects in `card-art`
- Frontend maps Scryfall → **`DeckAppCard`**, then applies preferences so UI/export use `faces[].image_url`

## Verify

```sql
select * from public.user_card_art limit 5;
select id, public, file_size_limit, allowed_mime_types
  from storage.buckets where id = 'card-art';
```
