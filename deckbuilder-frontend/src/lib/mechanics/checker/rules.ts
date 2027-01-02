import { allMechanics } from "../catalog";
import { lineAt, noReminders, type Wording } from "./text";

export type Role = "cause" | "benefit";

/** What one rule says about one card. */
export type Reading = {
  rule: string;
  mark: string;
  /** Null when the rule says the card should not have the mark. */
  role: Role | null;
  why: string;
  /** The printed line it comes from, when there is one. */
  line: string;
};

type Test = (words: Wording, has: (...marks: string[]) => boolean) => number | null;
type Rule = { id: string; mark: string; role: Role | null; why: string; test: Test };

const at = (text: string, pattern: RegExp): number | null => {
  const found = text.search(pattern);
  return found < 0 ? null : found;
};

const RULES: Rule[] = [];

function custom(id: string, mark: string, role: Role | null, why: string, test: Test) {
  RULES.push({ id, mark, role, why, test });
}

/** A card worded like this has the mark, unless it is also worded like `not` or has a mark that covers it. */
function has(id: string, mark: string, role: Role, why: string, pattern: RegExp, but: { not?: RegExp; unless?: string[]; own?: boolean } = {}) {
  custom(id, mark, role, why, (words, marked) => {
    if (but.unless && marked(...but.unless)) return null;
    const text = but.own ? words.own : words.text;
    const found = at(text, pattern);
    return found === null || but.not?.test(text) ? null : found;
  });
}

/** A card that has the mark but isn't worded for it. */
function lacks(id: string, mark: string, why: string, test: (words: Wording, marked: (...marks: string[]) => boolean) => boolean) {
  custom(id, mark, null, why, (words, marked) => (marked(mark) && test(words, marked) ? 0 : null));
}

const isSpell = (words: Wording) => /^(kindred )?(instant|sorcery)/.test(words.card.type.toLowerCase().replace("legendary ", ""));

// Tokens and creatures ------------------------------------------------------------------------------
has("creature-tokens", "creature-tokens", "cause", "Makes creature tokens", /creates? [^.\n]*creature tokens?\b/, { not: /would (create|be created)/ });
custom("creature-token-copies", "creature-tokens", "cause", "Makes creature tokens as copies", ({ text }) =>
  /noncreature|creature card named/.test(text) ? null : at(text, /creates? [^.\n]*tokens? that('s| are) (a copy|copies) of [^.\n]*creature/));
/** Tokens of one card type, by the type or by a kind that always has it, with copies of permanents of that type. */
function typedTokens(type: "artifact" | "enchantment", kinds: string, words = "") {
  const id = `${type}-tokens`;
  const made = new RegExp(
    `creates?\\b[^.\\n]*\\b(${type}|${kinds})( (creature|artifact|enchantment))* tokens?\\b|creates? [^.\\n]*tokens? that('s| are) (a copy|copies) of ([^.,\\n]*\\b${type}s?\\b(?! card)|[^.\\n]*except [^.\\n]*\\b${type}\\b)${words && `|${words}`}`
  );
  custom(id, id, "cause", `Makes ${type} tokens`, ({ text, own, card }) => at(text, made) ?? (new RegExp(`\\b${type}\\b`, "i").test(card.type) ? at(own, /creates? [^.\n]*tokens? that('s| are) (a copy|copies) of ~/) : null));
  has(`${id}-payoff`, id, "benefit", `Cares about ${type} tokens`, new RegExp(`(sacrifice|each|target|number of|if|whenever)( [^.,\\n]*)? ${type} tokens?\\b(?! named)`), { not: new RegExp(`(destroy|exile) target ${type} token`) });
}
typedTokens(
  "artifact",
  "treasure|clue|food|blood|map|powerstone|gold|junk|lander|mutagen|incubator|vibranium|thopter|servo",
  "\\b(investigates?|incubates?|fabricate)\\b|\\bgift a (treasure|food)|those tokens plus [^.\\n]*\\b(food|clue|treasure) token"
);
typedTokens("enchantment", "role|shard");
has("token-copy", "token-copy", "cause", "Makes a token that is a copy", /tokens? that('s a copy|'s a [^.\n]*copy| are copies|'re copies)/);
lacks("lord-for-a-turn", "lord", "The bonus doesn't last, so it isn't a Lord", ({ text }) =>
  /\bget[^.\n]*until end of turn/.test(text) && !/\b(get|gets|have|has|can't|gain)\b/.test(text.replace(/[^.\n]*(until (end of turn|your next turn)|this turn)[^.\n]*/g, "")));
custom("creature-spells", "creature-spell", "benefit", "Watches creature spells", ({ text }) =>
  /whenever you cast a noncreature/.test(text)
    ? null
    : at(text, /whenever (you|a player|an opponent) casts? (a|another|your first)( [^,.\n]*)? creature spell(?! or)|whenever you cast a creature or/));
has("team-pump", "team-pump", "cause", "Your creatures get bigger until end of turn", /(?<!target )(?<!untapped )(creatures you control|each creature you control|attacking creatures( you control)?|other creatures you control)[^.\n"]*\bgets? \+[^.\n]*until end of turn/);
has("pump", "pump", "cause", "A creature gets bigger until end of turn", /target [^.\n]*creature[^.\n]* gets? \+[^.\n]*until end of turn/, { unless: ["bloodrush"] });
has("doubles-power", "pump", "cause", "Doubles power this turn", /double (the power of )?target creature('s| you control's)? ?power|double target creature[^.\n]*power/);
has("cant-block", "cant-block", "cause", "Stops creatures from blocking", /(target|creatures?|that)[^.\n]* can't block\b(?! creatures)/, { not: /~ can't block|\bcan't block(,| alone)|can't attack or block/ });
has("cant-be-blocked", "evasion", "cause", "Can't be blocked", /can't be blocked/);
has("counts-creatures", "go-wide", "benefit", "Counts your creatures", /(for each|(?<!any )number of) creatures? you control(?! with)/);
has("power-four", "ferocious", "benefit", "Cares about power 4 or greater", /(if|as long as|only if) you control a creature with power (4|5) or greater|creatures? you control with power 4 or greater/);
has("uses-power", "big-power", "benefit", "Uses the power of your creatures",
  /(equal to|where x is|x is)[^.\n]*?\b(greatest|total|the sacrificed creature's) power\b|(?<!that player )(greatest power among|total power of)( other)? creatures you control/, { not: /(total power (4|10) or less|creature with the greatest power among creatures (that player|they)|opponents? control)/ });
has("protection", "protection", "cause", "Gives protection", /(gains?|have|has|with) [^.\n]*protection from/);
has("fights", "fight", "cause", "Fights", /\bfights?\b(?! (club|crime|the|fire))/);
lacks("fight-one-sided", "fight", "One-sided damage, not a fight", ({ text }) =>
  !/fight|deals damage equal to its power to (this|that)|each other|deal damage|that creature deals damage equal|each of those creatures deals/.test(text));
has("dealt-damage", "enrage", "benefit", "Triggers when it is dealt damage", /whenever ~ is dealt damage/);

// One card type or event, where the wider mark would join it with the wrong cards --------------------
has("artifacts-entering", "artifact-etb", "benefit", "Watches artifacts enter", /whenever [^,.\n]*\bartifacts?\b[^,.\n]*\b(enters?|(is|are) created)\b/);
has("artifacts-breaking", "artifact-dies", "benefit", "Watches artifacts go to the graveyard",
  /whenever [^,.\n]*(artifact|treasure|clue|food)[^,.\n]*(dies|(is|are) put into (?!an opponent's)[^,.\n]*graveyard from the battlefield|leaves? the battlefield)/, { not: /whenever [^,.\n]*artifact an opponent controls/ });
has("enchantments-entering", "constellation", "benefit", "Watches enchantments enter", /whenever [^,.\n]*\benchantments?\b[^,.\n]*\benters?\b/, { unless: ["eerie"] });
has("leaves-graveyard", "gy-leave", "benefit", "Cares about cards leaving your graveyard", /whenever [^,.\n]*\b(leaves?) your graveyard|cards? left your graveyard/);
has("opponent-draws", "opponent-draws", "benefit", "Watches opponents draw", /whenever [^,.\n]*\bopponent draws/);
has("your-attackers", "attackers", "benefit", "Cares about your creatures attacking",
  /whenever (you attack\b|(one or more|two or more|three or more|a|another|~ or another|each)( (?!goaded)[a-z-]+)*? (creatures? |tokens? |[a-z]+ )?you control[^,.\n]* attacks?\b(?! alone))|for each (other )?attacking [a-z]+ you control|number of (other )?attacking creatures|for each other (attacking creature|creature attacking)/);
has("noncombat-damage", "direct-damage", "benefit", "Cares about noncombat damage", /whenever [^,.\n]*noncombat damage|if [^,.\n]*would deal noncombat damage/);
has("everyone-damaged", "hits-everyone", "cause", "Damages every creature, yours too",
  /(deals?|do) [^.\n]*damage[^.\n]* to each (?!opponent)((other|nonwhite|attacking|untapped|tapped|non-\w+|nonflying|white|green|blue|black|red|nonartifact|and\/or|nontoken|noncreature) )*creature(?!s? (an opponent|your opponents|you don't|that player|defending player|target (player|opponent)|they|blocking|dealt damage|it |that (attacked|blocked)))/);
has("must-block", "must-block", "cause", "Makes creatures block", /must be blocked|able to block [^.\n]* do so|blocks? [^.\n]*this (turn|combat) if able/);

// Death and sacrifice -------------------------------------------------------------------------------
/** Its own death, without "or another creature". */
const OWN_DEATH = "when(ever)? ~(?![^,.\\n]* (or|and) (another|an?|one or more|other|equipped|enchanted) )([^,.\\n]* is put into (a|your) graveyard from the battlefield|( [^,.\\n]*)? dies\\b)";
has("own-death", "own-death", "benefit", "Triggers when it goes to the graveyard", new RegExp(OWN_DEATH), { own: true });
has("death-payoff", "aristocrats", "benefit", "Watches creatures die", /whenever (~ or )?(another|a|one or more)( other)?( nontoken)? creatures?( you control)? (dies?|die)\b/);
custom("sacrifice-outlet", "aristocrats", "cause", "Sacrifices creatures as a cost", (words) =>
  isSpell(words) ? null : at(words.own, /(^|\n|, )sacrifice (a|another|two|two other|three|x|any number of)( other| nontoken)? (untapped )?creatures?( or [a-z]+)?:/));
has("sacrifice-to-cast", "aristocrats", "cause", "Sacrifices a creature as its cost", /additional cost to cast this spell, sacrifice (a|two|x|one or more|any number of) creatures?/);
has("sacrifices-itself", "sacrifice", "cause", "Its cost sacrifices it", /(^|\n|, |— ?)sacrifice ~( and [^:\n]*)?:/, { own: true });
has("sacrifice-cost", "sacrifice", "cause", "Its cost is a sacrifice", /(^|\n|, |— ?)sacrifice (a|an|another|two|three|four|five|x|any number of|one or more) [^:.\n]*:/, { own: true });
custom("players-sacrifice", "sacrifice", "cause", "Makes players sacrifice", ({ text }) => {
  const kept = text.replace(/(when|if)[^,.\n]*sacrifices?[^,.\n]*,/g, (part) => " ".repeat(part.length));
  return at(kept, /(each|target|that|defending) (player|opponent|other player)s? sacrifices?|sacrifices (a|two|three|x|half)/);
});
has("sacrifice-payoff", "sacrifice", "benefit", "Rewards sacrificing", /whenever (you|a player|an opponent) sacrifices?/);

// Entering ------------------------------------------------------------------------------------------
has("enters-ability", "enters-ability", "benefit", "Its own enters ability", /(^|\n|— )when(ever)? ~ enters/, { own: true });
has("watches-entering", "etb", "benefit", "Watches others enter", /whenever (~ or )?(a|another|one or more)( other)?[^,.\n]*creatures?[^,.\n]* enters?\b/);
has("land-payoff", "landfall", "benefit", "Watches lands enter", /whenever (a|one or more|another) lands?( you control| an opponent controls)? enters?/);
custom("onto-battlefield", "put-into-play", "cause", "Searches a card onto the battlefield", ({ text }) => {
  for (const found of text.matchAll(/search your library for ([^\n]*?) onto the battlefield/g))
    if (!found[1].includes("hand") && !/\bland|plains|island|swamp|mountain|forest|gate card/.test(found[1])) return found.index;
  return null;
});
has("blinks", "blink", "cause", "Exiles something and returns it", /exile [^.\n]*(creature|permanent|artifact)[^\n]*(then )?return (it|that card|those cards|them|the exiled card)[^.\n]* to the battlefield/, { not: /leaves the battlefield/ });
has("returns-creatures", "reanimate", "cause", "Returns creatures to the battlefield", /return [^.\n]*creature card[^.\n]*(graveyard|graveyards) to the battlefield|put [^.\n]*creature card[^.\n]*graveyards? onto the battlefield/);

// Cards ---------------------------------------------------------------------------------------------
lacks("search-not-draw", "draw", "Searches, does not draw", ({ text }, marked) => marked("tutor") && !text.includes("draw"));
has("draws", "draw", "cause", "Draws cards", /(?<!would )(?<!opponent )(?<!whenever you )\b(you |then |may |and |^|\n|, |: |• |— )draws? (a|two|three|four|five|six|seven|x|that many|an additional)( additional)? cards?\b|draws? cards equal/, {
  unless: ["cantrip", "loot", "rummage", "wheels", "connive", "clues", "learn", "recruit", "explore"],
  not: /whenever (you|an opponent|a player) draws? (a|their|your)|(that|defending|target) (player|opponent)[^.\n]* draws?/,
});
has("draw-payoff", "draw", "benefit", "Rewards drawing", /whenever you draw a card/);
has("others-draw", "draw", "benefit", "Watches players draw", /whenever (a|each) player draws/);
has("everyone-draws", "group-hug", "cause", "Every player draws", /(?<!whenever )each player (may )?draws? (a|two|three|x|an additional) cards?/, { not: /whenever each|would draw/ });
has("everyone-draws-too", "draw", "cause", "Every player draws", /(?<!whenever )each player (may )?draws? (a|two|three|x|an additional) cards?/, { not: /whenever each|would draw/, unless: ["wheels"] });
has("second-draw", "seek-out", "benefit", "Second card drawn each turn", /whenever you draw your second card|draws? your second card/);
has("discard-cost", "discard", "cause", "Discards as a cost", /additional cost to cast [^,\n]*, [^.\n]*discard|discard (a|two|three|your|x|another)[^:.\n]*:/);
has("makes-discard", "opponent-discard", "cause", "Makes an opponent discard", /(target|each|each other|that|defending) (player|opponent)s? discards/, { unless: ["wheels"] });
has("everyone-discards", "discard", "cause", "Every player discards", /each player discards/, { unless: ["wheels"] });
has("discard-payoff", "discard-matters", "benefit", "Rewards discarding", /whenever (you (cycle or )?discard|a player discards)/);
has("their-discard-payoff", "opponent-discard", "benefit", "Rewards an opponent discarding", /whenever (an opponent|a player)[^.,\n]* discards\b/);
has("no-hand-limit", "hand-size", "cause", "No maximum hand size", /no maximum hand size/);
has("searches", "tutor", "cause", "Searches a library", /(?<!opponent )search your library/);
has("exile-and-play", "impulse", "cause", "Exiles cards you may play", /exile the top [^.\n]*cards? of your library[^\n]*(play|cast)/);
has("returns-cards", "gy-recur", "cause", "Returns cards from the graveyard", /return [^.\n]*cards?[^.\n]*from your graveyard to your hand/);
has("surveil-payoff", "surveil", "benefit", "Watches you surveil", /whenever you (scry or )?surveil/);

// Spells --------------------------------------------------------------------------------------------
has("second-spell", "flurry", "benefit", "Second spell each turn", /casts? (their|your|his or her) second spell/);
has("any-spell", "cast-spell", "benefit", "Watches any spell being cast", /whenever (you|an opponent|a player|another player) casts? (a|their first|another) spell(,| during| from (your|their) hand,)/);
has("noncreature-payoff", "noncreature-spell", "benefit", "Watches noncreature spells", /whenever (you|an opponent|a player) casts? (a|your first|their first) noncreature spell/);
has("instants-payoff", "spellslinger", "benefit", "Watches instants and sorceries", /whenever you cast (or copy )?(a|an|your first|your second) (instant or sorcery|instant and sorcery|instant, sorcery)/);
has("instants-cheaper", "spellslinger", "benefit", "Instants and sorceries cost less", /instant (and|or|and\/or) sorcery spells? you (next )?cast (this turn )?costs? /);
has("instants-in-graveyard", "spellslinger", "benefit", "Uses instants and sorceries in your graveyard", /(each |target |an? |all )?instant (or|and|and\/or) sorcery cards? (in|from) your graveyard/);
has("artifacts-cheaper", "artifacts-matter", "benefit", "Artifacts cost less", /artifact (and [a-z]+ )?spells you cast cost/);
has("enchantments-cheaper", "enchantress", "benefit", "Enchantments cost less", /enchantment (and [a-z]+ )?spells you cast cost/);
has("enchantments-payoff", "enchantress", "benefit", "Watches enchantment spells", /whenever you cast an enchantment/);
has("not-from-hand", "paradox", "benefit", "Casting from outside your hand", /(whenever|spells?) (you )?(play a land or )?cast [^.\n]*from anywhere other than (your|their) hand/);
has("from-graveyard", "paradox", "benefit", "Casting from outside your hand", /whenever (you|a player) (casts?|plays?) [^,.\n]*from (exile|your graveyard|a graveyard)|spells? you cast from exile/);
// Other cards. One that only makes itself cheaper does nothing for the rest of the deck.
has("cheaper-spells", "cost-reduce", "cause", "Makes other cards cost less", /(?:(?<!\bthis )\bspells?\b|\bcast\b)(?:(?!\bthis spell\b)[^.\n])* costs? \{[^}]+\} less to cast/);
has("free-spell", "free-spell", "cause", "Casts without paying", /without paying (its|their|that spell's|that card's) mana costs?/, { unless: ["cascade", "suspend", "discover", "rebound", "plot"] });
has("counters-spells", "counterspell", "cause", "Counters a spell", /(?<!can't be )\bcounter target [^.\n]*spell/, { not: /spell you control that/ });
has("copies-spells", "copy-spell", "cause", "Copies a spell", /copy (target|that|this|it|the) [^.\n]*spell|copy it\b[^.\n]*new targets/);
has("copies-abilities", "copy-ability", "cause", "Copies an ability", /copy (target|that) (activated|triggered|ability)|copy target [^.\n]*(activated|triggered) ability/);
has("other-type", "any-type", "cause", "Makes your creatures another creature type",
  /creatures? you control (is|are) (every creature type|the chosen (creature )?type)|equipped creature [^.\n]*is (every|all) creature types?/);
has("untaps-itself", "self-untap", "benefit", "Can untap itself for a cost", /(^|\n|, )[^"\n.]*: untap ~/, { not: /opponent|enchanted permanent|player may/ });
has("cheaper-abilities", "ability-cheaper", "cause", "Makes activated abilities cost less",
  /activated abilit(y|ies) (of|you|an?)[^.\n]* costs? \{(\d|x)\} less to activate|(?<!(equip|boast|cycling|ninjutsu) )abilities you activate[^.\n]* less to activate/);
has("returns-your-own", "recall", "cause", "Returns your own cards to your hand",
  /(?<!sacrifices )returns? (a|an|another|(another |up to one |up to one other )?target|up to one)( other)?( nonland| tapped)? (creature|permanent|artifact)( or [a-z]+)? you control to its owner's hand/);
has("keeps-your-board", "keeps-board", "cause", "All your creatures or permanents survive a board wipe",
  /(permanents|creatures) you control( and [^.\n]*)? (((have|gain|get)[^.\n]*) indestructible|phase out)/);
has("gives-your-own", "gives-away", "cause", "Gives something you control to another player",
  /(opponent|player) gains control of (another )?target [^.\n]*you control|exchange control of (two (other )?target (creatures|artifacts|permanents)|target (?!land)[^.\n]*you control)/);
has("every-combat", "combat-start", "benefit", "Happens in every combat on your turn", /at the beginning of (each )?combat(,| on your turn)/, { not: /first combat/ });
has("damage-again", "hits-again", "cause", "Can damage a chosen creature again and again",
  /(whenever [^.\n]*|:|\n[+−]\d+:) ?~ deals? (\d+|x|that much) damage to (any target|target creature|up to one target creature)/, { unless: ["ping", "fight", "bite"], not: /sacrifice ~|when ~ (enters|dies)|^\{?[^\n]*exile ~/ });
has("big-damage", "big-hit", "cause", "Can deal a lot of damage to a creature you choose",
  /deals? (x|[6-9]|\d\d) damage (to (any target|target creature)(?![^.\n]*(you don't control|opponent controls))|divided as you choose among)/, { unless: ["hits-again"] });
has("loses-you-the-game", "deadly-cost", "benefit", "Can lose you the game", /(?<!(don't|would) )(?<!if )you lose the game(?! for)/, { not: /don't lose the game for/ });
has("takes-counters-off", "counter-off", "cause", "Takes counters off other permanents", /remove (a|all|x|up to \w+) counters? from (target|a|any) (?!\w+ ?card)/);
has("fading-away", "bad-counters", "benefit", "Its counters make it leave", /(^|\n)(cumulative upkeep|vanishing|fading|persist)\b/);
has("no-damage", "damage-proof", "cause", "Takes no damage, or keeps your creatures from taking any",
  /prevent all (combat |noncombat )?damage that would be dealt to (~|enchanted creature|equipped creature|(other )?creatures you control)(?! and)/);
has("attacks-again", "attack-again", "cause", "Doubles attack triggers", /attack[^.\n]* causes? a triggered ability[^.\n]*additional time/);
has("triggers-again", "additional-trigger", "cause", "Makes abilities trigger again", /triggers? an additional time|triggers? (two|twice)/);
custom("x-spell", "x-spell", "cause", "Has X in its cost", ({ card }) => (/\{X\}/i.test(card.cost) ? 0 : null));
has("modal", "modal", "cause", "Lets you choose a mode", /choose (one|two|three|four|up to (one|two|three)|any number|one or (both|more))( —|\. )/);

// Interaction ---------------------------------------------------------------------------------------
has("kills", "removal", "cause", "Destroys or exiles something", /(destroy|exile) (another )?(target|up to (one|two|three)( other)? target) [^.\n]*(creature|permanent|artifact|enchantment|planeswalker)(?! card)(?! spell)/, {
  unless: ["blink", "airbend"],
  not: /(destroy|exile) [^.\n]*you (control|own)|(destroy|exile) [^.\n]*(creature|artifact|enchantment|permanent) (card|or [a-z]+ card)|return (that card|it|them|those cards|the exiled card)|(destroy|exile) (another )?(target|up to)[^.\n]*graveyard/,
});
has("kills-many", "wipe", "cause", "Destroys or exiles many", /(destroy|exile) all (?!other cards)[^.\n]*(creatures|permanents|artifacts|enchantments)(?! cards)(?! spells)/, { unless: ["blink"], not: /you control|return (the|those) |blocked by|blocking/ });
has("returns-to-hand", "bounce", "cause", "Returns things to hand", /return (target|up to|all|each|another target)(?![^.\n]*(graveyard|cards exiled))[^.\n]*to (its|their) owner'?s'? hands?/);
has("takes-control", "theft", "cause", "Takes control of something", /(?<!opponent )(?<!player )\bgain control of (?!~)/, { not: /(you own|you control that|opponent gains)/ });
has("untaps", "tap-untap", "cause", "Untaps things", /(?<!to )\buntap (target|all|each|up to|two|another|that creature|that land|equipped|enchanted)/, { not: /(can't|don't|doesn't) untap (target|all)/ });
/** A tap ability worth using twice: not one that only makes mana, or that uses the card up. */
custom("tap-ability", "tap-ability", "benefit", "Has an ability worth untapping it for", ({ own, text, card }) => {
  if (/^(kindred )?(instant|sorcery)/i.test(card.type) || card.type.includes("Land")) return null;
  for (const found of text.matchAll(/(?:^|\n|"|— |\| )([^.\n:"]*\{t\}[^.\n:"]*): ([^\n"]*)/g)) {
    const [whole, cost, effect] = found;
    if (/(sacrifice|exile|return) ~|unattach/.test(cost) || /activate only once|untap ~$/.test(effect)) continue;
    const first = effect.split(". ")[0];
    if (/\badds? /.test(first) && !/draw|create|deals?|put /.test(first)) continue;
    return own.includes(whole) ? found.index : at(text, /\{t\}/);
  }
  return null;
});
has("more-from-tapping", "mana-doubler", "cause", "Makes tapping for mana give more",
  /(whenever|if) (you tap|enchanted (land|forest)|a (player|land)|a basic land|a creature you control|a nonland permanent|a permanent|~)[^.\n]*for (mana|\{c\})[^.\n]*(adds?|produces?)/);
has("direct-damage", "burn", "cause", "Deals damage to players", /deals? (\d+|x) damage to (any target|each opponent|target (player|opponent)|each player|that player)/, { unless: ["ping"] });
has("graveyard-hate", "gy-hate", "cause", "Exiles cards from graveyards", /exile (target player's graveyard|each opponent's graveyard|all graveyards|all cards from (target|all|each)[^.\n]*graveyards?|(up to [a-z]+ )?target cards? from (a|an opponent's|a single) graveyard)/);
has("prevents-damage", "fog", "cause", "Prevents combat damage", /prevent all combat damage that would be dealt (this turn|by)/);

// Life and damage -----------------------------------------------------------------------------------
custom("land-costs-life", "pay-life", "cause", "Land that asks for life", (words) => (words.card.type.includes("Land") ? at(words.text, /you may pay \d+ life/) : null));
has("pays-life", "pay-life", "cause", "Pays life", /pay (\d+|x|half your) life/);
has("loses-life", "pay-life", "cause", "Makes you lose life", /(^|[.,:] |then |and |— |\n)you (may )?lose (\d+|x|that much|life equal|half|two|twice)[^.\n]*life|\bdeals? \d+ damage to you(\.| and)/, { not: /unless [^.\n]*(loses|you lose)|otherwise, you lose|opponent gets an emblem/ });
has("low-life", "low-life", "benefit", "Better as you lose life", /whenever you lose life|whenever you (gain or lose|lose or gain) life|life (you('ve| have)? lost|you lost)|(if|as long as|while) you have \d+ or less life|you've lost (\d+ or more )?life|you lost (\d+ or more )?life this turn|whenever you pay life|your life total is less than (your starting|half)|less life than (each|an|another|any) /);
has("life-loss", "lifeloss", "cause", "Makes players lose life", /(opponent|player)s? loses? (\d+|x|that much|half)[^.\n]*life/, { unless: ["drain"] });
has("life-gain", "lifegain", "cause", "Gains life", /you gain (\d+|x|that much) life/, { unless: ["drain"] });
has("life-gain-payoff", "lifegain", "benefit", "Rewards gaining life", /whenever you gain life/);
has("gained-life", "lifegain", "benefit", "Better if you gained life", /(you gained|you've gained)( \d+ or more)? life/);
has("drains", "drain", "cause", "Opponents lose life and you gain it", /(opponent|player) loses (\d+|x) life[^.\n]*(and|\.) you gain (\d+|x|that much) life|opponents? loses? (\d+|x) life[^.\n]*you gain life equal/);
has("damage-doubler", "damage-multiplier", "cause", "Adds to or doubles damage", /deals (double|triple|twice) that (much )?damage|deals that much damage plus/);

// Combat --------------------------------------------------------------------------------------------
has("extra-combat", "extra-combat", "cause", "Extra combat phase", /additional combat phase/);
has("attacks", "combat-trigger", "cause", "Triggers when it attacks", /whenever ~ (attacks|enters or attacks|and [^,\n]* attack|or [^,\n]* attacks)|whenever [^,.\n]*creatures?( you control)? attacks?\b/, { not: /attacks? (you\b|enchanted player)/ });
has("hits-player", "connect", "benefit", "Triggers on combat damage to a player", /whenever [^,.\n]*deals? combat damage to (a player|an opponent|one or more players|one of your opponents|a player or planeswalker)/);
lacks("not-in-combat", "combat-trigger", "Triggers before combat, not in it", ({ full }) => !/attack|combat damage|block|annihilator|mobilize|myriad|melee|firebending|exert/.test(full));

// Counters ------------------------------------------------------------------------------------------
has("plus-counters", "plus1", "cause", "Puts +1/+1 counters on something", /(?<!would |would be |whenever you |one or more counters are )\b(put|puts|enters with|enter with) (?!on )[^.\n]*\+1\/\+1 counters?/, { not: /counters would be put|whenever (you|one or more)[^,\n]* put[^,\n]*\+1\/\+1/ });
has("plus-counters-count", "plus1", "benefit", "Uses +1/+1 counters", /(for each|number of|remove (a|two|three|x|any number of)) \+1\/\+1 counters?|(with|has|have) (a |one or more )?\+1\/\+1 counters? on (it|them)/);
lacks("no-plus-counter", "plus1", "No +1/+1 counter on it", ({ full }) =>
  !/\b(backup|riot|modular|evolve|training|mentor|graft|unleash|undying|adapt|bolster|support|reinforce|scavenge|outlast|monstrosity|amplify|devour|bloodthirst|renown|fabricate|dethrone|ravenous|tribute|explores?|earthbend|connives?|endures?|incubate|amass|increment|sunburst|awaken|megamorph|squad|persist|maps?)\b/.test(full) &&
  !/\+1\/\+1 counter|counter|proliferate/.test(full));
has("minus-counters", "minus1", "cause", "Puts -1/-1 counters on something", /(put|puts|enters with) [^.\n]*-1\/-1 counters?/);
has("more-counters", "any-counters", "benefit", "Adds to any kind of counter", /would put (one or more|a) counters?|(one or more|if) counters would be put/);

// Mana and what it is made of -----------------------------------------------------------------------
custom("mana-creature", "dorks", "cause", "Creature that makes mana", (words) =>
  words.front.includes("Creature") ? at(words.own.split("\n//\n")[0], /\{t\}[^:\n]*: add /) : null);
custom("mana-artifact", "rocks", "cause", "Artifact that makes mana", (words) =>
  words.front.includes("Artifact") && !/Creature|Land/.test(words.front) ? at(words.own.split("\n//\n")[0], /\{t\}[^:\n]*: (choose[^.\n]*\. )?add /) : null);
lacks("land-not-rock", "rocks", "A land, not an artifact", ({ card, text }) => card.type.includes("Land") && !card.type.includes("Artifact") && !text.includes("artifact"));
has("extra-land", "extra-lands", "cause", "Extra land drop", /(an additional|two additional|three additional|any number of) lands? (this turn|on each|during)/);
lacks("hybrid-reminder", "hybrid", "Hybrid mana only in the reminder text", ({ card }) => !/\{\w\/\w\}/.test(noReminders(card.text) + card.cost));
custom("hybrid", "hybrid", "cause", "Hybrid mana in its cost", ({ card }) => (/\{([WUBRG]|2|C)\/[WUBRG]\}/i.test(card.cost) ? 0 : null));
has("flips-coins", "coin-flip", "cause", "Flips a coin", /flips? (a|two|three|x|that many|\w+) coins?\b/);
has("rolls-dice", "dice", "cause", "Rolls dice", /(?<!whenever you |whenever a player |would )\brolls? (a|two|x|one or more|the|that many|\w+) [^.\n]*(d\d+|dice|die)\b/, { not: /(whenever|would) [^,\n]*\broll/ });
custom("two-faced", "transform", "cause", "Two-faced card", ({ card }) => (card.layout === "transform" || card.layout === "modal_dfc" ? 0 : null));

// Types ---------------------------------------------------------------------------------------------
const TYPES: [string, string, string][] = [
  ["aura", "Aura", "It is an Aura"], ["equipment", "Equipment", "It is an Equipment"], ["vehicles", "Vehicle", "It is a Vehicle"], ["sagas", "Saga", "It is a Saga"],
  ["pw", "Planeswalker", "It is a planeswalker"], ["snow", "Snow", "It is snow"], ["arcane", "Arcane", "It is Arcane"], ["battles", "Battle", "It is a battle"],
  ["curses", "Curse", "It is a Curse"], ["shrines", "Shrine", "It is a Shrine"], ["gates", "Gate", "It is a Gate"], ["lessons", "Lesson", "It is a Lesson"], ["classes", "Class", "It is a Class"],
  ["cases", "Case", "It is a Case"], ["rooms", "Room", "It is a Room"], ["attractions", "Attraction", "It is an Attraction"], ["contraptions", "Contraption", "It is a Contraption"],
  ["mounts", "Mount", "It is a Mount"], ["backgrounds", "Background", "It is a Background"], ["trap", "Trap", "It is a Trap"],
  ["stickers", "Stickers", "Sticker sheet"],
];
for (const [mark, type, why] of TYPES) {
  const word = new RegExp(`\\b${type}\\b`);
  custom(`type-${mark}`, mark, "cause", why, ({ card }) => (word.test(card.type) ? 0 : null));
}

// Wider wording -------------------------------------------------------------------------------------
// Keywords given to other things. Printed ones come from the card's keyword list.
const GIVEN = ["flying", "trample", "haste", "first strike", "double strike", "lifelink", "deathtouch", "vigilance", "menace", "reach", "hexproof", "indestructible", "shroud", "flash", "ward", "infect", "wither", "flashback", "regenerate", "protection", "landwalk", "intimidate", "fear", "prowess", "undying", "persist", "convoke", "cascade", "cycling", "evoke", "foretell", "myriad", "skulk", "toxic"];
for (const keyword of GIVEN) {
  const w = keyword === "ward" ? "ward\\b" : `${keyword}\\b`;
  const pattern = new RegExp(`\\b(gains?|have|has|loses?) (?!been)([^.\\n"]*(,| and| or| your choice of) )?${w}|token[^.\\n"]* with ([^.\\n"]*(,| and) )?${w}|\\ba?n? ?${w} counter|"([^"\\n]*, )?${w}`);
  const loses = new RegExp(`\\bloses? [^.\\n"]*${w}|\\b(if|as long as|while) [^,.\\n]* (has|have) ${w}|with ${w} can be|as though (it|they) (had|didn't have) ${w}`);
  const role = keyword === "prowess" ? "benefit" : "cause";
  custom(`gives-${keyword.replace(" ", "-")}`, keyword.replace(" ", "-"), role, `Gives ${keyword}`, ({ text }) => {
    if (!text.includes(keyword)) return null;
    return loses.test(text) ? null : at(text, pattern);
  });
}

const DAMAGE = "deals? (\\d+|x|that much|twice x|damage equal[^.\\n]*|half [^.\\n]*) ?(damage )?(divided as you choose among |to )";
custom("damages-creature", "removal", "cause", "Damages a creature", ({ text }) =>
  at(text, new RegExp(`${DAMAGE}[^.\\n]*(any target|target [^.\\n]*(creature|planeswalker|permanent)|targets)`)));
has("damage-any-target", "burn", "cause", "Deals damage", new RegExp(`${DAMAGE}[^.\\n]*(any target|any other target|targets|target player|target opponent|each opponent|each player|that player|defending player)`), { unless: ["ping"], not: /creature[^.\n]* (target player|target opponent|that player|defending player)[^.\n]* control|planeswalker that player controls/ });
has("shrinks", "removal", "cause", "Shrinks a creature", /target [^.\n]*creature[^.\n]* gets? -(\d+|x)\/-([1-9]\d*|x)[^.\n]*until end of turn/);
has("edict", "removal", "cause", "Makes a player sacrifice a creature", /(target|each|that) (player|opponent) sacrifices (a|an|two|three|x)( nontoken| attacking| legendary)? ?(creature|permanent|creature or planeswalker)/);
has("jails", "removal", "cause", "Exiles something until it leaves", /exile [^.\n]*target [^.\n]*(creature|permanent|artifact|enchantment)[^.\n]* until ~ leaves the battlefield/);
has("tucks", "removal", "cause", "Puts something into its owner's library", /(target [^.\n]*(creature|permanent)[^.\n]*(shuffles it into|on (the )?(top|bottom) of))|put target [^.\n]*(creature|permanent)[^.\n]* (on|into) [^.\n]*library/);
has("damages-each", "wipe", "cause", "Damages every creature", /deals? [^.\n]*damage[^.\n]* to each (?!opponent)[^.\n]*creature/);
has("shrinks-all", "wipe", "cause", "Shrinks every creature", /(all|each)( other)? [^.\n]*creatures?[^.\n]* gets? -(\d+|x)\/-([1-9]\d*|x)/);
has("destroys-each", "wipe", "cause", "Destroys or exiles many", /(destroy|exile) (each|all) (?!other cards|card)(other |nontoken |nonland |attacking |[a-z]+ )?(creature|permanent|artifact|enchantment|planeswalker)s?(?! cards?)/, { unless: ["blink"], not: /graveyard|you control|block|touch|exile all creature cards/ });
has("destroys-land", "land-destruction", "cause", "Destroys lands", /destroy (target|all|two target|three target|up to [a-z]+ target|x target|each)( nonbasic| tapped| other| snow)?( artifact(,| or)| creature(,| or)| enchantment,?( or)?)* ?(lands?|plains|island|swamp|mountain|forest)s?\b/);
has("sacrifices-lands", "land-destruction", "cause", "Makes players lose lands", /(each player|target player|opponent|that player) sacrifices? [^.\n]*\blands?\b/);
has("taps", "tap-untap", "cause", "Taps things", /(?<!\w)tap (target|all|each|up to|x target|two target|enchanted|another target|that|those)/);
has("untaps-more", "tap-untap", "cause", "Untaps things", /(?<!to )(?<!don't )(?<!doesn't )(?<!can't )\buntap (it|~|those|them|x target|all|any number|a|an|one|equipped)\b/, { not: /doesn't untap during|(can't|don't|doesn't) untap (target|all)/ });

// Lords and types
custom("lord", "lord", "cause", "A lasting bonus for your creatures", ({ text }) => {
  const kept = text.replace(/[^.\n]*(until (end of turn|your next turn)|"[^"\n]*creature attacks)[^.\n]*/g, (part) => " ".repeat(part.length));
  return at(kept, /((creatures?|[a-z]+s|[a-z]+folk|tokens?|kithkin|elves) (tokens )?you control( of the chosen type| with [^.\n]*)?|other [a-z -]+|all [a-z]+s|creatures? of the chosen type) (each )?(get|gets) \+[\dx]+\/\+[\dx]+/);
});
has("chosen-type", "tribal", "benefit", "Cares about a creature type", /choose a creature type|of the chosen type|shares? a creature type/);
has("artifacts-you-control", "artifacts-matter", "benefit", "Cares about artifacts", /affinity for artifacts|artifacts? (creatures? |tokens? )?you control(?! (gain|leave)[^.\n]*opponent)|whenever (you cast|a|another|one or more|~ or another) (an )?(noncreature )?artifacts?\b|sacrifice (an|another|two|three|x) (other )?artifacts?\b|artifact cards? (from|in) (your|a) (graveyard|hand)|search your library for an? [^.\n]*artifact|(an|for each|number of|whenever you cast an) artifacts?\b(?! creature token)[^.\n]*you control/);
has("enchantments-you-control", "enchantress", "benefit", "Cares about enchantments", /enchantments? (creatures? )?you control|enchantment cards? (from|in) your|whenever (an|another|one or more) enchantments?/);
has("lands-you-control", "lands-matter", "benefit", "Cares about lands", /(for each|number of|x or more|five or more|six or more|seven or more|eight or more) (basic |other |tapped |untapped )?(lands?|plains|islands?|swamps?|mountains?|forests?)\b|as long as you control (a|an) (plains|island|swamp|mountain|forest)|lands you control|land cards? (in|from) your graveyard/, { not: /whenever a land|choose up to/ });
has("legends", "legacy", "benefit", "Cares about legendary things", /(another|other|a|each|target|nontoken|whenever you cast a|one or more|number of) (attacking |nontoken )?legendary (creature|permanent|spell|card)|legendary (creatures|permanents|spells)( and [^.\n]*)? you|was legendary/, { not: /(destroy|exile) target legendary|legendary [a-z]+ named|legendary (creature|permanent) an opponent|targets a legendary|doesn't control a legendary/ });
has("walkers", "pw", "benefit", "Cares about planeswalkers", /planeswalkers? (you control|spells?|cards? from)|a card named [^.\n]*(gideon|jace|liliana|chandra|nissa|ajani|teferi|vraska|kaya)|loyalty abilit/);
has("commanders", "command-zone", "benefit", "Cares about commanders", /your commander|commanders? you (own|control)|from the command zone|cast a commander|target commander/, { not: /color identity|can be your commander|"[^"]*commander/ });
has("equipped", "equipment", "benefit", "Cares about Equipment", /as long as (~|it) is equipped|equipped creatures you|equipment (card|you control|spells?|abilit|attached)|(an|another|each) equipment (enters|card|you)|~ is equipped/);
has("auras", "aura", "benefit", "Cares about Auras", /(an|each|another|target|whenever you cast an) aura (card|spell|you control|and|attached)|aura (spells|cards)|is enchanted\b|enchanted creatures? you|auras you control/);
has("historic", "historic", "benefit", "Cares about historic cards", /\bhistoric\b/);
has("modified", "modified", "benefit", "Cares about modified creatures", /\bmodified\b/);
has("creature-of-color", "creature-color", "benefit", "Cares about creatures of a color", /\b(other |nontoken |each |target |another |untapped |a |an )?(?<!is )(white|blue|black|red|green|multicolored|monocolored|colorless|nonblack|nonwhite) creatures? (you control|spells?|cards?|get|or planeswalker|enters|dies)/, { not: /creates? [^.\n]*creature token[^.\n]*(you control)?$/ });
has("color-spells", "color-spell", "benefit", "Watches spells of a color", /(whenever|when) (you|a player|an opponent) casts? (a|your first|another) (white|blue|black|red|green|multicolored|colorless|spell that's|colored)[^.\n]* ?spell|(white|blue|black|red|green|multicolored|colorless) spells you cast/);

// Libraries, hands and graveyards
// Setting up the top card, using it, and looking at many cards to take some are three marks.
const SOME = "(two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|x|that many|twice that many|a number of|\\d+)";
has("sets-top-card", "top-set", "cause", "Puts cards it picks on top of the library",
  /(from|in) your (graveyard|hand)[^.\n]*on top of your library|on top of your library (from|in any order)|search your library[^\n]*put (that card|those cards|it|them) on top|put (that card|those cards|it|them|the (card|rest|other)s?) (back )?on (the )?top of your library|(back|rest) (on top )?in any order|look at the top [^.\n]*your library[^\n]*(top or bottom|on top|back in any order)/,
  { not: /rest on the bottom of your library in any order/ });
// Exiling one unseen card to play it (impulse) is not enough for this one.
has("uses-top-card", "topdeck", "cause", "Uses the top card of the library",
  /(play|cast|activate)\b[^.\n]*from the top of your library|play with the top card of your library|(look at|reveals?) the top card of your library/);
has("digs", "dig", "cause", "Looks at several top cards and takes some",
  new RegExp(`(look at|reveals?) (the top ${SOME}( plus one)? cards|${SOME} cards from the top|cards from the top)(?! of (target|an) (opponent|player))`), { not: /look at the top [^.\n]*\.[^.\n]*(back[^.\n]*in any order|top or bottom|on top)/ });
has("bottom", "bottom-library", "cause", "Puts cards on the bottom of a library", /(on|to) the bottom of (your|their|its|that|his|a|target)[^.\n]*librar/);
has("fills-graveyard", "gy-fill", "cause", "Puts your cards into your graveyard", /(the rest|the other|them|that card|it|those cards|one|any number of them|cards?)[^.\n]* into your graveyard|\byou mill|(^|\n|, |— |then |\. )mill (a|two|three|four|five|six|x|\w+) cards?|\bdredge\b/);
has("cantrip", "cantrip", "cause", "A spell that also draws a card", /(^|\n)draw a card( at the beginning of the next turn's upkeep)?\./);
has("loot", "loot", "cause", "Draws, then discards", /(?<!player |opponent |players )draws? (a|two|three|four|x|that many)[^.\n]* cards?[^\n]{0,24}(, then|\. if you do,|\. then|, and)( you)? (discards?|discard (a|two))/);
has("rummage", "rummage", "cause", "Discards, then draws", /(discard (a|your|up to|any number|two|one or more|x)[^\n:]*(\. if you do, |, then |\. when you do, |\. )draws?|discard (a|two|another) (\w+ )?cards?[^:\n]*: draw (a|two|that))/);
has("wheel", "wheels", "cause", "Hands thrown away and drawn again", /(discards?|shuffles?)[^.\n]*(their|your|his or her) (hand|hands)[^.\n]*(, then|, and|\. then)[^\n]*draws?/);
has("hand-count", "hand-size", "benefit", "Counts cards in hand", /(number of |for each |\d or (more|fewer) |(two|three|four|five|six|seven|no|one) (or (more|fewer) )?)cards? in (your|their|that player's|target|each|his or her|defending|an opponent's|all|its)[^.\n]* ?hands?/);
has("graveyard-to-play", "gy-recur", "cause", "Brings cards back from the graveyard", /(return|cast|play|put)[^.\n]*(from (your|a|any|their) graveyard)[^.\n]*(battlefield|hand|library|this turn|\.|$|if|by)|(you may|can) (cast|play) (this card|~)[^.\n]* from (your|the) graveyard/, { not: /exile [^.\n]*cards? from your graveyard:/ });
has("returns-itself", "gy-recur", "cause", "Comes back from the graveyard", /return (this card|~|it|that card) (from your graveyard )?to (its owner's hand|your hand|the battlefield)/, { not: /exile (?!this card)[^\n]*return/ });
has("reanimates-itself", "reanimate", "cause", "Comes back to the battlefield", /return (this card|~|it|that card|that creature card) (from your graveyard )?to the battlefield/, { not: /exile (?!this card)[^\n]*return|transformed/ });
has("puts-from-graveyard", "reanimate", "cause", "Returns creatures to the battlefield", /(put|return) [^.\n]*(creature|permanent|dead|legendary)[^.\n]*graveyards? (onto|to) the battlefield/, { not: /return [^.\n]*noncreature/ });
has("graveyard-exile", "gy-hate", "cause", "Exiles cards from graveyards", /exiles? [^.\n]*(from (a|an opponent's|target player's|defending player's|that player's|their|each|any|all|one or more|a single) [^.\n]*graveyards?|(all|each|that player's|target|target player's|their|each player's) graveyards?\b)|if a card would be put into (a|an opponent's) graveyard/);
has("plays-from-exile", "impulse", "cause", "Exiles cards you may play", /exile [^\n]*(top|library)[^\n]*(you may (play|cast) (that|those|it|them|this|the exiled|a|one|cards|spells|lands)|may play it|play that card)/);
has("from-hand-into-play", "put-into-play", "cause", "Puts a card onto the battlefield", /puts? (?!target)[^.\n]*(creature|permanent|artifact|enchantment|equipment|aura|dragon|elf|goblin|[a-z]+) cards?[^.\n]*(from (your|their|his or her) hand|from among them|revealed this way|with mana value[^.\n]*)[^.\n]* onto the battlefield/, { not: /onto the battlefield[^\n]*graveyard|puts? (a|any number of|up to [a-z]+|two|all) (basic )?land cards?/ });

// Life, mana, rules
has("gains-life-equal", "lifegain", "cause", "Gains life", /\byou( may)? gain (\d+|x|that much|life equal|half|twice)( life)?/, { unless: ["drain"], not: /would gain life/ });
has("loses-life-equal", "lifeloss", "cause", "Makes players lose life", /(opponent|player|they|controller|owner|opponents)( may)?( have [^.\n]*)? loses? (\d+ |x |that much |half |twice [^.\n]*)?(their )?life/, { unless: ["drain"], not: /whenever [^,\n]*loses? (life|\d)|lose life equal to[^.\n]*and you gain/ });
has("prevents", "heal", "cause", "Prevents damage or regenerates", /prevent (the next|all|that|x|\d+|half|any)[^.\n]*damage|prevent that|regenerate (target|it|enchanted|another|each)|remove all damage/, { not: /damage can't be prevented/ });
has("one-shot-mana", "ritual", "cause", "A burst of mana", /(^|\n|then |sacrifice ~: |, sacrifice ~: |exile ~: )add (x mana|\{[^.\n]*\{|(two|three|four|five|seven) mana|an amount)/, { unless: ["treasure"] });
has("uncounterable", "uncounterable", "cause", "Can't be countered", /can't be countered/);
has("costs-more", "tax", "cause", "Makes things cost more", /costs? (an additional )?\{[^}]+\} more|unless (its|their|that|the|they) (controller|player|opponent)?[^.\n]*pays?/);
has("locks", "stax", "cause", "Stops players from doing things", /(players?|opponents?|you|creatures?|spells|permanents|artifacts|lands)[^.\n]* can't (cast|untap|play|attack|search|activate|enter|draw|be activated)|doesn't untap during its controller's|don't untap during their controllers?|skips?(?! your)[^.\n]*(step|phase|turn)|at the beginning of each player's upkeep, that player sacrifices/, { not: /~ can't (attack|block)|this turn|can't be countered/ });
has("ping", "ping", "cause", "Deals 1 damage over and over", /(\{t\}|\{\w\}|sacrifice [^:\n]*)[^:\n]*: [^\n]*deals 1 damage to/);
has("bite", "bite", "cause", "One creature damages another", /deals? damage equal to its power to (target|another|up to|any|each)/, { unless: ["fight"] });
has("becomes-creature", "land-animation", "cause", "Turns a land into a creature", /lands?[^.\n]* (becomes?|are|is) (a |an )?(x|\d+)\/(x|\d+)[^.\n]*(creature|elemental)|~ becomes a \d+\/\d+[^\n]*it's still a land/);
has("copies-creature", "copy-creature", "cause", "Becomes a copy of a creature", /(enters?|become|becomes) [^.\n]*(as )?a copy of [^.\n]*(creature|permanent)/, { not: /noncreature permanent/ });
has("leaves", "ltb", "benefit", "Triggers when something leaves", /when(ever)? [^.\n,]*leaves the battlefield/, { not: /until ~ leaves/ });
has("dies-any", "dies", "benefit", "Watches things die", /when(ever)? (?!~(?! or (another|an?) )[^,.\n"]* (dies|is put into))[^,.\n"]*(creatures?|tokens?|~|it|you control|permanent|aura)[^,.\n"]* (dies|die|is put into (a|your|its owner's) graveyard from the battlefield|are put into [^,\n]*graveyard from the battlefield)/, { not: /\broll/ });
has("type-dies", "aristocrats", "benefit", "Watches creatures die", /whenever [^,.\n]*(creature|elf|goblin|zombie|vampire|you control|token)[^,.\n]* (dies|die)\b/, { not: /whenever (equipped|enchanted) creature dies/ });
has("spells-instant-sorcery", "spellslinger", "benefit", "Cares about instants and sorceries", /instant (and|or|and\/or) sorcery (spells?|cards?)|instant, sorcery|instants? and sorcer(y|ies) you/);
has("combat-other", "combat-trigger", "cause", "Triggers in combat", /whenever [^,.\n]*\b(attacks?|blocks?|becomes blocked|deals combat damage)\b|attacking creatures you control|at the beginning of combat|at end of combat/);
has("combat-hit", "connect", "benefit", "Triggers on combat damage to a player", /(whenever|when) [^,.\n]*(deals?|dealt) (combat )?damage to (a|an|one or more|that|target|defending|one of|each|any)[^,.\n]*(player|opponent|opponents)/);
has("enters-others", "etb", "benefit", "Watches others enter", /whenever [^,.\n]*(another|a|an|one or more|each)[^,.\n]* enters?\b(?! or attacks)/, { not: /whenever (~ or )?(an?|another|one or more)( other| nontoken| double-faced)* (lands?|artifacts?|enchantments?)( you control)?( with [^,.\n]*)? enters?/ });
has("mana-counter", "charge", "cause", "Uses charge counters", /charge counters?/);
has("energy", "energy", "cause", "Uses energy", /\{e\}/);
custom("adventure", "adventure", "cause", "Has an Adventure", ({ card }) => (card.type.includes("Adventure") ? 0 : null));
has("token-watch", "tokens", "benefit", "Cares about tokens", /(sacrifice|each|for each|whenever|another|number of|a|one or more) (creature )?tokens? (you control|enters|would be created|is created)|tokens you control|sacrifice a token|would create|tokens would be created/);
has("destroys-other", "removal", "cause", "Destroys or exiles something", /(destroy|exile) (another |up to [a-z]+ |x |two |three |any number of )?(other )?target [^.\n]*(creature|permanent|artifact|enchantment|planeswalker|equipment|vehicle|token|aura|nonland)s?(?! cards?)(?! spells?)|destroy (that|enchanted) (creature|permanent)/, { unless: ["blink", "airbend"], not: /attached to a land|(destroy|exile) [^.\n]*target [^.\n]*(you (both )?(control|own)|graveyard)|(gets? \+|gains? )[^\n]*destroy (that|enchanted) creature|creature you control[^\n]*destroy that creature/ });
has("gives-cards", "group-hug", "cause", "Gives other players something", /(each player|target opponent|each opponent|that player|its controller|each other player|any player|an opponent)( may)? (draws?|creates?|gains?|searches|puts? a card)[^.\n]*/, { not: /each opponent (draws|gains)[^.\n]*unless/ });
has("same-names", "same-name", "benefit", "Cares about cards with the same name", /(same name|any number of cards named)/);
has("color-changes", "color-change", "cause", "Changes colors", /becomes? the color|(is|are|becomes?) (all colors|colorless|white|blue|black|red|green)\b[^.\n]*(until|in addition)/);
has("monarch", "monarch", "cause", "Makes a monarch", /\bmonarch\b/);
has("wins", "alt-win", "cause", "Wins the game", /(you|player) wins? the game|loses? the game/, { not: /can't (win|lose)|don't lose/ });
has("devotion", "devotion", "benefit", "Counts devotion", /\bdevotion to\b/);
has("their-graveyard", "opp-graveyard", "benefit", "Uses cards in opponents' graveyards",
  /(number of|for each|(put|cast|play|choose|target)\b)[^.\n]*(in|from) (an opponent's|that player's|target opponent's|each opponent's|your opponents'|opponents') graveyards?|an opponent has (seven|eight) or more cards in their graveyard/, { not: /exile (target|up to)[^.\n]*from (an opponent's|that player's) graveyard\.?$/ });
has("opponents-get-cards", "opponent-draws", "cause", "Makes opponents draw",
  /(target opponent|each player|each opponent|each other player|an opponent|other players?|its (controller|owner)|that (creature|spell|permanent)'s (controller|owner))( may)?( each)? draws? /, { unless: ["wheels"], not: /(whenever|if|when) (an opponent|each player|a player|your opponents?|players)( would)? draws?|can't draw|each player who/ });
has("graveyard-count", "gy-count", "benefit", "Counts cards in graveyards", /(number of|for each)[^.\n]*cards?[^.\n]* in (your|all|their|that player's|target)[^.\n]*graveyards?/);
has("moves-counters", "move-counters", "cause", "Moves counters", /move (a|one|any number|all|x|two|up to)[^.\n]*counters?/);
has("stun", "stun", "cause", "Uses stun counters", /stun counters?/);
has("goads", "goad", "cause", "Goads", /\bgoad(s|ed)?\b|attacks? (each combat|this turn) if able/);
has("becomes-tapped", "becomes-tapped", "benefit", "Triggers when tapped", /whenever [^,.\n]*(becomes|become) tapped/);
has("high-life", "lifelink-matter", "benefit", "Better with a high life total", /(where x is|equal to) your life total|you have (at least )?\d\d+ or more life|you have at least \d+ life more than|more life than an opponent/);
has("shuffles", "shuffle", "cause", "Shuffles things into a library", /shuffles? [^.\n]*(graveyard|hand|~|it|them|this card|permanents?|creature)[^.\n]* into [^.\n]*librar/);
has("on-the-stack", "stack", "cause", "Works on the stack", /(change|choose) (the|new) targets? (of|for) (target|that|it|~)|counter target (activated|triggered|ability)|end the turn|split second/);
has("enter-counter-keyword", "keyword-counters", "cause", "Uses keyword counters", /(flying|trample|lifelink|deathtouch|menace|reach|haste|vigilance|hexproof|indestructible|first strike|double strike) counter/);
has("searches-more", "tutor", "cause", "Searches a library", /search your [^.\n]*library/);
has("steals", "theft", "cause", "Takes something from another player", /gains? control of (?!~)|(cast|play)[^.\n]*(that player's|opponent's|they own|you don't own)|you control target player/, { not: /(opponent|player) gains control/ });
has("bounces", "bounce", "cause", "Returns things to hand", /return(s)? (?!this card|~)(?![^.\n]*(graveyard|cards? exiled))[^.\n]*to (its|their|your|that player's|his or her)( owner'?s?'?)? hands?/);
has("exile-zone", "exile", "cause", "Works with exiled cards", /cards? (you own )?(in|from) exile|exiled with ~|cards? exiled/);
has("discards-more", "discard", "cause", "Discards", /(you|then)( may)? discard\b|discard (a|two|three|your|x|another|this|that|one)\b/, { unless: ["wheels", "loot", "rummage"] });
has("draws-more", "draw", "cause", "Draws cards", /(?<!controller |owner |player |opponent |players |opponents |they |of them )(?<!may )\bdraws? (a|an|one|two|three|four|five|six|seven|eight|x|that many|up to|cards|twice|half)\b[^.\n]*cards?/, { unless: ["cantrip", "loot", "rummage", "wheels", "connive", "learn", "recruit"], not: /would draw|whenever [^,.\n]*draws?/ });
has("into-hand", "draw", "cause", "Puts cards into your hand", /(put|puts) [^.\n]* into (your|their) hand/, { unless: ["tutor", "cantrip", "loot", "rummage", "wheels", "gy-recur", "seek"] });
has("sacrifices", "sacrifice", "cause", "Sacrifices something", /\bsacrifices? (a|an|another|two|three|four|any number|x|half|all|that many|one|it|~|this|all|the|[a-z]+)\b/, { not: /whenever [^,.\n]*sacrifices?|would sacrifice/ });
has("casts-free", "free-spell", "cause", "Casts without paying", /without paying/, { unless: ["cascade", "suspend", "discover", "rebound", "plot"] });


// Creature types ------------------------------------------------------------------------------------
const ODD_PLURALS: Record<string, string> = {
  elves: "el(?:f|ves)", wolves: "wol(?:f|ves)", dwarves: "dwar(?:f|ves|fs)", werewolves: "werewol(?:f|ves)", faeries: "faer(?:ie|ies)", allies: "all(?:y|ies)",
  mercenaries: "mercenar(?:y|ies)", merfolk: "merfolk", fish: "fish", myr: "myr", samurai: "samurai", kithkin: "kithkin", treefolk: "treefolk",
};
/** In the creature type category without being one creature type. */
const NOT_A_TYPE = new Set(["lord", "tribal", "changeling", "sea-creatures", "party", "outlaws", "kindred", "colorless-creatures"]);

type TypeRule = { mark: string; stem: string; payoff: RegExp; token: RegExp };
let typeRules: TypeRule[] = [];
let typeRulesFor = "";

/** One pair of rules for each creature type in the catalog, so a type the owner adds is checked too. */
function creatureTypes(): TypeRule[] {
  const ids = allMechanics().filter((mark) => mark.family === "tribes" && !mark.retired && !NOT_A_TYPE.has(mark.id)).map((mark) => mark.id);
  const key = ids.join();
  if (key === typeRulesFor) return typeRules;
  typeRulesFor = key;
  typeRules = ids.map((mark) => {
    const w = ODD_PLURALS[mark] ?? `${mark.replace(/s$/, "")}(?:s|es)?`;
    return {
      mark,
      stem: mark.slice(0, 3),
      payoff: new RegExp(
        `\\bother ${w}( creatures)?( you control)? (get|have|gain)|(?<!non-)\\b${w}( creatures| tokens)? you control (get|have|gain)|(for each|number of) (other )?(attacking )?${w}( you control| on the battlefield| card)|whenever (~ or )?(a|an|another|one or more)( other)?( nontoken)? ${w}( you control)? (enters?|dies?|attacks?|deals?)|\\b${w} (creature )?spells? you cast|whenever you cast (a|an|another) ${w} (creature )?spell|sacrifice (a|an|another|two|three) ${w}\\b[^.\\n]*:`
      ),
      token: new RegExp(`creates? [^.\\n]*\\b${w}\\b[^.\\n]* creature tokens?`),
    };
  });
  return typeRules;
}

/** Everything the rules say about a card. `marked` tells which marks it has, or is about to get. */
export function readRules(words: Wording, marked: (...marks: string[]) => boolean): Reading[] {
  const out: Reading[] = [];
  for (const rule of RULES) {
    const found = rule.test(words, marked);
    if (found !== null) out.push({ rule: rule.id, mark: rule.mark, role: rule.role, why: rule.why, line: rule.role && words.text.trim() ? lineAt(words, words.text, found) : "" });
  }
  for (const rule of creatureTypes()) {
    if (!words.text.includes(rule.stem)) continue;
    const payoff = at(words.text, rule.payoff);
    if (payoff !== null) out.push({ rule: "type-payoff", mark: rule.mark, role: "benefit", why: "Rewards that creature type", line: lineAt(words, words.text, payoff) });
    const token = at(words.text, rule.token);
    if (token !== null) out.push({ rule: "type-token", mark: rule.mark, role: "cause", why: "Makes that creature type", line: lineAt(words, words.text, token) });
  }
  return out;
}
