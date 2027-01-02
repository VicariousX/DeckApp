import { subtype, who, type Who } from "./noun";

/**
 * Splits a card's text into abilities, and each ability into what it waits for or uses up and what
 * it makes happen. Only rules, in the order cards use them: wording nobody thought of is left out, so
 * an ability can have too few facts, and a missing one never means the card can't do it.
 */

/** Something that happens, and to what. */
export type Fact = [event: string, who: Who];

export type Ability = {
  kind: "activated" | "triggered" | "keyword" | "spell" | "cost" | "enters" | "static";
  /** Any one of these sets it off. */
  when: Fact[];
  /** What it uses up, and what it grows with. */
  uses: Fact[];
  makes: Fact[];
  /** Given to other cards by this one, in quotes. */
  granted?: boolean;
  /** Its words as they stand on the card, without the reminder text. */
  says: string;
};

/** One face, or a whole card that has only one. */
export type Face = { type: string; text: string };

const fact = (event: string, who: Who = {}): Fact => [event, who];
const SELF: Who = { self: true };
const YOURS: Who = { side: "you" };
const CREATURE: Who = { types: ["creature"], side: "you" };
const token = (...types: string[]): Who => ({ types, token: true, side: "you" });
const isEmpty = (who: Who) => Object.keys(who).length === 0;
const counters = (text: string) => (text.includes("+1/+1") ? "plus" : text.includes("-1/-1") ? "minus" : "counter");

/** What a trigger waits for. */
function waitsFor(raw: string): Fact[] {
  const text = raw.trim();
  const out: Fact[] = [];
  const before = (verb: string) => {
    const found = text.match(new RegExp(`^(.*?)\\b${verb}`));
    return found ? who(found[1].replace(/^(one or more|a|an) /, "")) : {};
  };
  // "~ or another creature" waits for both.
  const put = (event: string, it: Who) => {
    out.push([event, it]);
    if (/^~ (or|and|and\/or) (another|a|one or more|up to)/.test(text)) out.push([event, SELF]);
    if (/^~ (or|and|and\/or) (another|a|one or more)/.test(text)) {
      delete it.self;
      it.other = true;
    }
  };
  if (/\benters?\b/.test(text)) {
    const it = before("enters?\\b");
    if (text.includes("under your control")) it.side = "you";
    if (text.includes("under an opponent's control")) it.side = "opponent";
    put("enters", it);
  }
  if (/\b(dies|die)\b/.test(text)) put("dies", before("(?:dies|die)\\b"));
  if (/put into (a|your|its owner.s|an opponent.s) graveyard from (the battlefield)/.test(text)) {
    const it = before("(?:is|are) put");
    put("leaves", it);
    put("sacrificed", { ...it });
  } else if (/put into (a|your|an opponent.s) graveyard|leaves? your graveyard/.test(text)) {
    put(text.includes("leave") ? "gy-leave" : "gy", { ...before("(?:is|are|leaves?)\\b"), side: text.includes("opponent") ? "opponent" : "you" });
  } else if (/leaves? the battlefield/.test(text)) put("leaves", before("leaves?\\b"));
  if (/\battacks?\b/.test(text) && !/attacks? you\b/.test(text)) put("attacks", text.startsWith("you ") ? { ...who(text.slice(3)), side: "you" } : before("attacks?\\b"));
  if (/deals? (combat )?damage to/.test(text)) put(text.includes("combat") ? "hits" : "deals", before("deals?\\b"));
  else if (/deals? (combat |noncombat )?damage/.test(text)) put("deals", before("deals?\\b"));
  if (/(is|are) dealt/.test(text)) put("hurt", before("(?:is|are)\\b"));
  if (/you gain (or lose )?life/.test(text)) put("lifegain", {});
  if (/(opponent|player)s? (loses?|gains or loses) life/.test(text)) put("opponent-loses", {});
  if (/you lose life/.test(text)) put("you-lose", {});
  if (/you draw|a player draws/.test(text)) put("draw", {});
  if (/opponent draws|a player draws/.test(text)) put("opponent-draws", {});
  if (/you (cycle|discard|cycle or discard)|a player discards/.test(text)) put("discard", text.includes("discard") ? who(text.split("discard").at(-1)!) : {});
  if (/you cycle/.test(text)) put("cycled", {});
  if (/opponent discards|a player discards/.test(text)) put("opponent-discards", {});
  if (/\b(cast|casts|copy)\b/.test(text)) {
    const parts = text.split(/\bcasts?\b|\bcopy\b/);
    const it = who(/\bcasts?\b/.test(text) ? parts[1] : parts.at(-1)!);
    if (!text.includes("opponent casts") && !it.self) put("cast", { ...it, ...(/first|second|third/.test(text) ? { nth: true } : {}) });
    if (text.includes("copy")) put("copied", it);
  }
  if (/becomes? tapped|is tapped for mana|you tap .* for mana/.test(text)) put("tapped", text.startsWith("you tap") ? who(text.slice(7)) : before("(?:becomes?|is)\\b"));
  if (/becomes? untapped|untaps?\b/.test(text)) put("untapped", before("(?:becomes?|untap)"));
  if (/counters?( is| are)? (is |are )?(put|placed)|you put .*counters?/.test(text)) put(counters(text), text.includes(" on ") ? who(text.split(" on ").at(-1)!) : {});
  if (/sacrifices? /.test(text) && !text.includes("opponent sacrifices")) put("sacrificed", who(text.slice(text.indexOf("sacrifice") + 9).replace(/^s+/, "")));
  if (/create .*tokens?/.test(text)) put("enters", { ...who(text.slice(text.indexOf("create") + 6)), token: true, side: "you" });
  if (/mills? /.test(text)) put("gy", YOURS);
  if (/you scry/.test(text)) put("scry", {});
  if (/you (scry or )?surveil/.test(text)) put("surveil", {});
  return out;
}

/** Whose life or cards it is about, when that is not you. */
const THEM = /^(each opponent|target opponent|that player|target player|an opponent|each player|each other player|that opponent|defending player|opponents|your opponents|any opponent)/;
const CLAUSES = /(?<=[a-z0-9}~"'])(?:\. |; |, then |, and (?=you|put|then|create|draw|untap|each|it|target)| and (?=you (?!control|own)|each|draw|untap|put|target|create|gain \d|lose|~ deals|discard|scry|surveil|return|sacrifice|add|deals|mill|exile|destroy|that player)|, )/;
const ARTIFACT_TOKENS = new Set(["treasure", "food", "clue", "blood", "gold", "map", "junk", "powerstone", "lander", "equipment", "vehicle"]);

/** What an effect does, clause by clause. `named` is what "it" stands for at the start. */
function effects(raw: string, named: Who = {}): Fact[] {
  const out: Fact[] = [];
  const add = (event: string, it: Who = {}) => void out.push([event, it]);
  let last = named;
  /** A phrase, with "it" and "that creature" filled in from what was named before. */
  const thing = (phrase: string): Who => {
    const it = who(phrase);
    if (!isEmpty(last) && /^(it|itself)\b/.test(phrase.trim())) return { ...last };
    if (!it.that || isEmpty(last)) return it;
    delete it.that;
    return { ...last, ...it };
  };
  const text = raw
    // A list of types is one phrase, not several clauses.
    .replace(/\b(artifact|creature|enchantment|land|planeswalker|instant)s?, (?=(?:\w+, )*(?:and\/or|and|or) )/g, "$1 or ")
    .replace(/\b(artifact|creature|enchantment|land)s?, (?:and\/or|and|or) (?=(?:artifact|creature|enchantment|land|planeswalker)s?\b)/g, "$1 or ")
    .replace(/\bup to (one|two|three|four|five|six|x|\d+|that many) /g, "");

  for (const part of text.split(CLAUSES)) {
    const clause = part
      .trim()
      .replace(/^\.+|\.+$/g, "")
      .replace(/^(then |instead |otherwise |if you do, |when you do, |until end of turn, |until your next turn, )+/, "")
      .replace(/^(you may |for each [^,]+, )+/, "");
    if (!clause || /^(if .*would|as long as|unless|activate)/.test(clause)) continue;
    let found: RegExpMatchArray | null;

    if ((found = clause.match(/\bcreates? (.+)/))) {
      const made = found[1];
      const copied = made.match(/cop(?:y|ies) of ([^,."]+)/);
      if (copied) {
        const it: Who = { ...thing(copied[1]), token: true };
        add("copied-permanent", it);
        add("enters", { ...it, side: "you", copy: true });
        continue;
      }
      const it = who(made.split(" with ")[0].split(" named ")[0]);
      const types = new Set(it.types);
      if (it.subs?.some((sub) => ARTIFACT_TOKENS.has(sub))) types.add("artifact");
      if (/\d+\/\d+|x\/x/.test(made)) types.add("creature");
      last = { types: [...types], subs: it.subs, token: true, side: /^(target opponent|each opponent|an opponent|that player|its controller|their controller|its owner)/.test(clause) ? "opponent" : "you" };
      add("enters", { ...last, colors: it.colors });
      if (it.subs?.includes("treasure")) add("mana");
      continue;
    }
    if ((found = clause.match(/\breturns? (.+?) to (.+)/))) {
      const [, what, to] = found;
      const buried = what.includes("graveyard");
      const it = thing(what.replace(/from .*graveyards?/, ""));
      if (what.includes("your graveyard")) it.side = "you";
      if (to.includes("battlefield")) {
        if (last.exiled) add("blink", { ...last });
        else if (buried) {
          add("reanimate", it);
          add("enters", { ...it, side: "you", again: true });
        } else if (/^(it|~|that card|that creature)/.test(what)) {
          const back = isEmpty(it) ? SELF : it;
          add("enters", { ...back, again: true });
          add("reanimate", { ...back });
        }
      } else if (to.includes("hand")) add(buried ? "regrow" : "bounce", it);
      // It comes back as something else, so it can't die as a creature a second time.
      if (out.length && (text.includes("it's an enchantment") || text.includes("exile it if it would"))) out.push([out.pop()![0], { ...it, self: undefined, types: ["enchantment"] }]);
      continue;
    }
    if ((found = clause.match(/\bexiles? (.+)/))) {
      if (found[1].includes("graveyard")) continue;
      if (!found[1].includes("top")) {
        last = { ...who(found[1]), exiled: true };
        continue;
      }
    }
    if ((found = clause.match(/\bputs? (.+?) onto the battlefield/))) {
      const it = who(found[1]);
      const buried = found[1].includes("graveyard");
      if (it.types) delete it.all;
      add("enters", { ...it, side: "you", again: buried });
      if (buried) add("reanimate", it);
      continue;
    }
    if ((found = clause.match(/\b(?:tap or )?untaps? (.+)/)) && !/doesn't|don't/.test(clause)) {
      add("untapped", thing(found[1]));
      if (/\blands?\b/.test(found[1])) add("mana");
      continue;
    }
    if ((found = clause.match(/\btaps? (.+)/))) {
      add("tapped", thing(found[1]));
      continue;
    }
    if ((found = clause.match(/\bdestroys? (.+)/))) {
      add("dies", thing(found[1]));
      continue;
    }
    if ((found = clause.match(/\bsacrifices? (.+)/))) {
      const it = thing(found[1]);
      if (/^(each opponent|target opponent|that player|target player)/.test(clause)) it.side = "opponent";
      add("sacrificed", it);
      continue;
    }
    const them = THEM.test(clause);
    if (/\bgains? (\d+|x|that much|twice|life equal|half|an amount)/.test(clause) && clause.includes("life") && !them) add("lifegain");
    if (them && /loses? .*life/.test(clause)) add("opponent-loses");
    if (/^(you )?lose .*life|you lose /.test(clause)) add("you-lose");
    if ((found = clause.match(/deals? (.+?) damage(?: .*?)? to (.+)/) ?? clause.match(/deals? (damage) (?:equal .*?)?to (.+)/))) {
      const to = found[2];
      if (/any (other )?target|player|opponent|controller|that creature or/.test(to)) {
        add("opponent-loses");
        add("damage");
      }
      if (/creature|any (other )?target/.test(to)) add("hurt", who(to));
      if (/^(~|itself)/.test(to)) add("hurt", SELF);
    }
    if (/\bdraws? \w+/.test(clause) && !/(can't|would) draw/.test(clause)) {
      if (/^(each opponent|target opponent|that player|an opponent)/.test(clause)) add("opponent-draws");
      else {
        add("draw");
        if (/^(each player|target player)/.test(clause)) add("opponent-draws");
      }
    }
    if (/\bdiscards? /.test(clause)) {
      if (/^(each opponent|target opponent|target player|that player|an opponent|each player|defending)/.test(clause)) add("opponent-discards");
      if (!/^(each opponent|target opponent|target player|that player|an opponent|defending)/.test(clause)) out.push(fact("discard"), fact("gy", YOURS));
    }
    if (/\bmills? /.test(clause)) add("gy", { side: /^(each opponent|target opponent|that player|an opponent|.*controller|opponents)/.test(clause) ? "opponent" : "you", maybe: /^(target player|each player|any number of target)/.test(clause) });
    if (/\bsurveil /.test(clause)) out.push(fact("surveil"), fact("gy", YOURS));
    if (/\bscry /.test(clause)) add("scry");
    if ((found = clause.match(/\bputs? (.+?) counters? (?:from .* )?on(?:to)? (.+)/)) && !clause.includes("on the bottom")) add(counters(found[1]), thing(found[2]));
    if (clause.startsWith("populate")) add("enters", token("creature"));
    if (clause.includes("proliferate")) add("proliferate");
    if ((found = clause.match(/\badds? (.+)/)) && /\{[wubrgc]\}|mana/.test(found[1])) add("mana");
    if (/\bcopy (it|that|target|the|up to|each)\b/.test(clause)) add("copied", { ...who(clause.slice(clause.indexOf("copy") + 4)), ability: clause.includes("ability") });
    if (/you get .*\{e\}/.test(clause)) add("energy");
    if (clause.includes("extra turn")) add("turn");
    if (clause.includes("additional combat")) add("combat");
    if (/\b(play|cast) (.+) from|without paying|cast (it|that card|them)/.test(clause)) {
      const { types, not } = who(clause);
      add("cast", { types, not });
    }
    if ((found = clause.match(/^(.+?) (?:gets?|gains?|has|have) (.+)/))) out.push(...granted(thing(found[1].replace(/ each$/, "")), found[2]));
    if (/can't be blocked/.test(clause)) add("evasive", thing(clause.split("can't")[0]));
    if ((found = clause.match(/target ([^.]+?)(?: until| to | gets?| gains?| deals?|$)/)) && !/target (player|opponent)/.test(clause)) last = who(found[1]);
    if (clause.includes("search your library for ")) last = { ...who(clause.slice(clause.indexOf("for") + 3).split(",")[0]), side: "you" };
  }
  return out;
}

const KEYWORDS_GIVEN: [string, RegExp][] = [
  ["evasive", /\b(flying|trample|menace|can't be blocked|shadow|fear|intimidate|horsemanship|skulk|walk\b)/],
  ["haste", /\bhaste/],
  ["double-strike", /\bdouble strike/],
  ["lifelink", /\blifelink/],
];

/** What "gets +1/+1 and has flying" gives to `it`. */
function granted(it: Who, words: string): Fact[] {
  const out: Fact[] = [];
  if (/\+\w+\/\+|double/.test(words)) out.push(["power", it]);
  if (/-\d+\/-[1-9x]/.test(words)) out.push(["dies", it]);
  const plain = words.replace(/"[^"]*"/g, "");
  for (const [event, is] of KEYWORDS_GIVEN) if (is.test(plain)) out.push([event, it]);
  return out;
}

/** What a cost uses up, and what paying it does. */
function costs(text: string): { uses: Fact[]; makes: Fact[] } {
  const uses: Fact[] = [];
  const makes: Fact[] = [];
  for (const raw of text.split(/, (?=[a-z{])/)) {
    const cost = raw.trim();
    let found: RegExpMatchArray | null;
    if (/^(\{[^}]+\})+$/.test(cost)) {
      if (cost.includes("{t}")) {
        uses.push(fact("untapped", SELF));
        makes.push(fact("tapped", SELF));
      }
      if (cost.includes("{q}")) {
        uses.push(fact("tapped", SELF));
        makes.push(fact("untapped", SELF));
      }
      if (cost.includes("{e}")) uses.push(fact("energy"));
      if (/\{(?![tqe0]\})[^}]+\}/.test(cost)) uses.push(fact("mana"));
    } else if ((found = cost.match(/^sacrifice (.+)/))) {
      const it: Who = { ...who(found[1]), side: "you" };
      uses.push(["fodder", it]);
      makes.push(["sacrificed", it]);
    } else if (/^pay .+ life/.test(cost)) {
      uses.push(fact("lifegain"));
      makes.push(fact("you-lose"));
    } else if (cost.startsWith("discard")) {
      uses.push(fact("draw", { cost: true }));
      makes.push(fact("discard"), fact("gy", YOURS));
    } else if ((found = cost.match(/^tap (.+)/))) {
      const it: Who = { ...who(found[1]), side: "you" };
      uses.push(["having", it]);
      makes.push(["tapped", it]);
    } else if ((found = cost.match(/^untap (.+)/))) {
      uses.push(["tapped", who(found[1])]);
      makes.push(["untapped", who(found[1])]);
    } else if ((found = cost.match(/^remove (.+?) counters? from (.+)/))) {
      const kind = counters(found[1]);
      uses.push([kind === "minus" ? "minus-removed" : kind, who(found[2])]);
    } else if ((found = cost.match(/^put (.+?) counters? on (.+)/))) makes.push([counters(found[1]), who(found[2])]);
    else if ((found = cost.match(/^return (.+?) to/))) makes.push(["bounce", { ...who(found[1]), side: "you" }]);
    else if (/^exile ~ from your graveyard/.test(cost)) uses.push(fact("gy", { side: "you", own: true }));
    else if (/^exile .*graveyard/.test(cost)) uses.push(fact("gy", YOURS));
    else if ((found = cost.match(/^exile ((?:a|an|another|two) .+you control)/))) uses.push(["fodder", { ...who(found[1]), token: true }]);
    else if (/^([+−-]?\d+$|[+−-]x$)/.test(cost)) uses.push(fact("loyalty"));
    else if (cost.startsWith("mill")) makes.push(fact("gy", YOURS));
  }
  return { uses, makes };
}

const FROM_GRAVEYARD = fact("gy", YOURS);
const FODDER = fact("fodder", CREATURE);
const SACRIFICE = fact("sacrificed", CREATURE);
const PLUS = fact("plus", SELF);
const BACK = fact("enters", { self: true, again: true });
const TOKEN_OF_SELF = fact("enters", { self: true, token: true, side: "you" });

/** What each keyword uses, and what it makes happen. */
const KEYWORDS: Record<string, [uses: Fact[], makes: Fact[]]> = {
  undying: [[fact("dies", SELF)], [BACK, PLUS]],
  persist: [[fact("dies", SELF), PLUS], [BACK, fact("minus", SELF)]],
  prowess: [[fact("cast", { not: ["creature"] })], []],
  lifelink: [[fact("power", SELF)], [fact("lifegain")]],
  exploit: [[FODDER], [SACRIFICE]],
  extort: [[fact("cast")], [fact("opponent-loses"), fact("lifegain")]],
  storm: [[fact("cast")], []],
  flashback: [[FROM_GRAVEYARD], [fact("gy-leave")]],
  escape: [[FROM_GRAVEYARD], [fact("gy-leave")]],
  disturb: [[FROM_GRAVEYARD], [fact("gy-leave")]],
  "jump-start": [[FROM_GRAVEYARD], [fact("discard")]],
  aftermath: [[FROM_GRAVEYARD], []],
  retrace: [[FROM_GRAVEYARD], []],
  unearth: [[FROM_GRAVEYARD], [fact("gy-leave"), BACK]],
  encore: [[FROM_GRAVEYARD], [fact("enters", { self: true, token: true, side: "you", copy: true })]],
  eternalize: [[FROM_GRAVEYARD], [TOKEN_OF_SELF]],
  embalm: [[FROM_GRAVEYARD], [TOKEN_OF_SELF]],
  delve: [[FROM_GRAVEYARD], []],
  threshold: [[FROM_GRAVEYARD], []],
  delirium: [[FROM_GRAVEYARD], []],
  dredge: [[fact("draw")], [FROM_GRAVEYARD]],
  convoke: [[fact("having", CREATURE)], []],
  improvise: [[fact("having", { types: ["artifact"], side: "you" })], []],
  "affinity for artifacts": [[fact("having", { types: ["artifact"], side: "you" })], []],
  crew: [[fact("having", CREATURE)], [fact("tapped", CREATURE)]],
  cycling: [[], [fact("discard"), fact("cycled"), fact("draw"), FROM_GRAVEYARD]],
  connive: [[], [fact("draw"), fact("discard"), FROM_GRAVEYARD, PLUS]],
  madness: [[fact("discard")], []],
  evoke: [[fact("blink", SELF)], [fact("sacrificed", SELF)]],
  devour: [[FODDER], [SACRIFICE, PLUS]],
  casualty: [[FODDER], [SACRIFICE]],
  evolve: [[fact("enters", CREATURE)], [PLUS]],
  modular: [[fact("dies", SELF)], [fact("plus", { types: ["artifact", "creature"] })]],
  adapt: [[], [PLUS]],
  riot: [[], [PLUS]],
  outlast: [[], [PLUS]],
  explore: [[], [PLUS, FROM_GRAVEYARD]],
  bolster: [[], [fact("plus", { types: ["creature"] })]],
  support: [[], [fact("plus", { types: ["creature"] })]],
  proliferate: [[], [fact("proliferate")]],
  populate: [[fact("enters", token("creature"))], [fact("enters", token("creature"))]],
  afterlife: [[fact("dies", SELF)], [fact("enters", { ...token("creature"), subs: ["spirit"] })]],
  amass: [[], [fact("enters", { ...token("creature"), subs: ["army"] }), fact("plus", { types: ["creature"] })]],
  fabricate: [[], [PLUS, fact("enters", token("artifact", "creature"))]],
  investigate: [[], [fact("enters", { ...token("artifact"), subs: ["clue"] })]],
  incubate: [[], [fact("enters", token("artifact"))]],
  mobilize: [[fact("attacks", SELF)], [fact("enters", { ...token("creature"), subs: ["warrior"] })]],
  myriad: [[fact("attacks", SELF)], [fact("enters", { self: true, token: true, side: "you", copy: true })]],
  "battle cry": [[fact("attacks", SELF)], [fact("power", CREATURE)]],
  annihilator: [[fact("haste"), fact("combat")], []],
  ninjutsu: [[fact("evasive")], [fact("bounce", CREATURE)]],
  infect: [[fact("evasive", SELF), fact("power", SELF)], []],
  toxic: [[fact("evasive", SELF)], []],
  "double strike": [[fact("power", SELF)], []],
  cascade: [[], [fact("cast")]],
  buyback: [[], [fact("cast", { again: true })]],
  rebound: [[], [fact("cast")]],
};
const KEYWORD_LIST = Object.keys(KEYWORDS).map((word) => [word, new RegExp(`^${word}\\b`)] as const);
/** Keywords that say nothing about other cards, so a line of them is not read as a sentence. */
const PLAIN =
  /^(flying|first strike|vigilance|trample|haste|reach|menace|deathtouch|defender|flash|hexproof|indestructible|shroud|ward|protection|equip\b|enchant\b|changeling|fear|intimidate|shadow|kicker|foretell|morph|disguise|suspend|partner|horsemanship|skulk|reconfigure|split second|devoid|companion|choose a background|read ahead|cumulative upkeep|echo|phasing|sunburst|multikicker|overload|transmute|bloodthirst|dash|emerge|plot|offspring|impending|warp|mutate|banding|flanking|bushido|living weapon|bestow|melee|escalate|soulbond|\w+walk|\w+cycling)/;

/** What an ability grows with: "for each creature you control". */
function growsWith(text: string): Fact[] {
  const out: Fact[] = [];
  for (const [whole, what] of text.matchAll(
    /(?:for each|number of|among|as long as you control|if you control|unless you control|equal to the (?:total )?\w+ of) (?:other |another |a |an |two |three |four |five |the )?([^.,]+?) ?(?:you control|$|[.,])/g
  )) {
    if (what.includes("graveyard")) out.push(fact("gy", { side: what.includes("opponent") ? "opponent" : "you" }));
    else if (what.includes("hand")) out.push(fact("draw"));
    else if (what.includes("counter")) out.push(fact(what.includes("+1/+1") ? "plus" : "counter"));
    else {
      const it = who(what);
      if (whole.includes("you control") && (it.types || it.subs) && it.side !== "opponent") out.push(["having", { ...it, side: "you" }]);
    }
  }
  if (!out.length && /cards? (are |is )?in (your|all) graveyards?|cards? (from|in) your graveyard/.test(text)) out.push(FROM_GRAVEYARD);
  if (text.includes("for each creature") && !text.includes("you control")) out.push(fact("having", { types: ["creature"] }));
  if (/equal to (its|~'s|that creature's|the sacrificed creature's|the greatest|their) power|power equal|total power|where x is (its|~'s) power/.test(text)) out.push(fact("power", /its|~'s/.test(text) ? SELF : {}));
  if (/you gained? (\d+ or more )?life|life you gained/.test(text)) out.push(fact("lifegain"));
  if (/creatures? died|died this turn/.test(text)) out.push(fact("dies", { types: ["creature"] }));
  if (text.includes("lost life this turn")) out.push(fact("opponent-loses"));
  if (/you've drawn|cards? you.ve drawn/.test(text)) out.push(fact("draw"));
  if (/spells? (you.ve )?cast this turn|cast another spell/.test(text)) out.push(fact("cast"));
  return out;
}

const HAPPENS: Record<string, string> = { dying: "dies ", entering: "enters ", attacking: "attacks ", leaving: "leaves " };

/** Doublers, and what a card does for as long as it is there. */
function standing(text: string): { uses: Fact[]; makes: Fact[] } {
  const uses = growsWith(text);
  const makes: Fact[] = [];
  const more: Who = { more: true };
  if (/would (create|put|be created).*tokens?|tokens? would be created/.test(text)) {
    uses.push(fact("enters", { token: true, side: "you" }));
    makes.push(fact("enters", { token: true, side: "you", more: true }));
  }
  if (/counters? would be (put|placed)|would (put|place|get|have) .*counters?/.test(text)) {
    for (const kind of text.includes("+1/+1") ? ["plus"] : ["plus", "counter"]) {
      uses.push(fact(kind));
      makes.push(fact(kind, more));
    }
  }
  if (text.includes("would gain life")) {
    if (!text.includes("opponent")) uses.push(fact("lifegain"));
    if (/loses? that much life|opponent/.test(text) && text.includes("lose")) uses.push(fact("opponent-loses"));
  }
  if (text.includes("would draw") && !text.includes("opponent")) uses.push(fact("draw"));
  if (text.includes("opponent would lose life")) uses.push(fact("opponent-loses"));
  if (/opponents? would mill/.test(text)) uses.push(fact("gy", { side: "opponent", mill: true }));
  if (/would deal (combat |noncombat )?damage/.test(text) && !/if (~|equipped creature|enchanted creature) would|combat damage/.test(text)) uses.push(fact("damage"));
  if (/triggers? an additional time/.test(text)) {
    const cause = text.match(/^if (.+?) causes/)?.[1].replace(/dying|entering|attacking|leaving/g, (word) => HAPPENS[word]);
    const events = cause ? waitsFor(cause) : [];
    uses.push(...(events.length ? events.map(([event]) => fact(`has:${event}`)) : [fact("has:trigger", who(text))]));
  }
  if (/activated abilities .*cost.* less/.test(text)) uses.push(fact("has:mana"));
  if (/you may (play|cast) .*(from|top)/.test(text)) {
    makes.push(fact("cast"));
    if (text.includes("graveyard")) uses.push(FROM_GRAVEYARD);
  }
  for (const [, whose, words] of text.matchAll(/(?:^|, |and )([^,"]*?) (?:get|gets|have|has|gain) ([^.]+)/g)) {
    if (/opponents? |can't/.test(whose)) continue;
    const it = who(whose.replace(/^(as long as|if) .*/, "~"));
    makes.push(...granted(it, words));
    const wide = !it.self && !it.host && (it.subs || it.token || it.types?.some((type) => type !== "creature"));
    if (wide || (it.types?.join() === "creature" && it.side === "you" && words.includes("+"))) uses.push(["having", { ...it, side: "you" }]);
  }
  if (text.includes("extra turn")) makes.push(fact("turn"));
  if (text.includes("legend rule")) uses.push(fact("copied-permanent", { legendary: true }));
  if (text.includes("has all activated abilities")) uses.push(text.includes("graveyard") ? FROM_GRAVEYARD : fact("has:tap"));
  if (/additional lands?/.test(text)) makes.push(fact("enters", { types: ["land"], side: "you" }));
  if (/pay .*life rather|life rather than pay/.test(text)) uses.push(fact("lifegain"));
  if (/untap .* during each other/.test(text)) makes.push(["untapped", who(text.slice(text.indexOf("untap") + 5).split("during")[0])]);
  return { uses, makes };
}

const COST = /^((?:\{|sacrifice|pay|discard|tap |untap |remove|put |return|exile|mill)[^:]*|[+−-]?\d+|[+−-]x): (.+)$/;
/** The comma after what it waits for, past the ones in a list such as "an artifact, creature, or land enters". */
const TRIGGER = /^(when|whenever|at) (.+?), (?!(?:or|and|an?|\w+|\w+ \w+)?,? ?(?:or|and) (?!if)[^,]*,)(.+)$/;
const TRIGGER_ANY = /^(when|whenever|at) (.+?), (.+)$/;
const MAY_PAY = /(?:you may )?(pay (?:\{[^}]+\})+|sacrifice (?:a|an|another)[^.,]*|discard [^.,]*|pay \d+ life|tap an untapped [^.,]*)(?=\. if you do|\. when you do)/;

function readAbility(line: string, isSpell: boolean, isGranted?: boolean): Omit<Ability, "says"> {
  const ability = (kind: Ability["kind"], parts: Partial<Ability>): Omit<Ability, "says"> => ({ kind, when: [], uses: [], makes: [], ...parts, granted: isGranted });
  // Abilities in quotes are read on their own, and the words before a long dash only name this one.
  const text = line.replace(/"[^"]*"/g, '"…"').replace(/^([a-z][a-z' !,-]{2,40}) — (?=[a-z{])/, "");

  const activated = text.match(COST);
  if (activated) {
    const { uses, makes } = costs(activated[1]);
    return ability("activated", { uses: [...uses, ...growsWith(activated[2])], makes: [...makes, ...effects(activated[2])] });
  }
  const triggered = text.match(TRIGGER) ?? text.match(TRIGGER_ANY);
  if (triggered) {
    const when = waitsFor(triggered[2]);
    const body = triggered[3];
    const pays = body.match(MAY_PAY);
    const paid = pays ? costs(pays[1].replace(/^pay (?=\{)/, "")) : { uses: [], makes: [] };
    const named: Who = { ...when[0]?.[1] };
    delete named.other;
    delete named.nontoken;
    return ability("triggered", { when, uses: [...growsWith(body), ...paid.uses], makes: [...effects(body, named), ...paid.makes] });
  }
  const words = text.split(/, |; /).map((word) => word.trim());
  const known = words.flatMap((word) => KEYWORD_LIST.filter(([, is]) => is.test(word)).map(([name]) => KEYWORDS[name]));
  if (text.length < 90 && words.every((word) => PLAIN.test(word) || KEYWORD_LIST.some(([, is]) => is.test(word)))) {
    return ability("keyword", { uses: known.flatMap(([uses]) => uses), makes: known.flatMap(([, makes]) => makes) });
  }
  if (isSpell && !text.startsWith("if ~")) {
    const extra = text.match(/^as an additional cost to cast ~, (.+?)\.?$/);
    if (extra) return ability("cost", costs(extra[1]));
    const makes = effects(text);
    const rest = makes.length ? { uses: [], makes: [] } : standing(text);
    return ability("spell", { uses: [...growsWith(text), ...rest.uses], makes: [...makes, ...rest.makes] });
  }
  const enters = text.match(/^~ enters with (.+?) counters?/);
  if (enters) return ability("enters", { uses: growsWith(text), makes: [fact(enters[1].includes("+1/+1") ? "plus" : "counter", SELF)] });
  return ability("static", standing(text));
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Nothing in brackets runs over the end of a line, so the lines stay the same ones. */
const withoutReminders = (text: string) => text.replace(/\([^)\n]*\)/g, "");

/** Rules text in small letters, without reminder text, with ~ for the card's own name. */
function plain(name: string, type: string, text: string): string {
  let out = withoutReminders(text);
  for (const face of name.split(" // ")) {
    const first = face.split(" ")[0];
    const short = type.includes("Legendary") && first.length > 3 && !subtype(first.toLowerCase()) ? [first] : [];
    for (const called of [...new Set([face, face.split(",")[0], ...short])].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(`(?<!\\w)${escaped(called)}(?![\\w-])`, "g"), "~");
  }
  return out
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/\bthis (creature|artifact|enchantment|permanent|land|equipment|aura|vehicle|token|card|spell|siege|saga|class|case|planeswalker|mount|spacecraft|room)\b/g, "~");
}

/** Every line of a card, as it is read here. */
export const linesOf = (name: string, faces: Face[]): string[] => {
  const type = faces.map((face) => face.type).join(" // ");
  return faces.flatMap((face) => plain(name, type, face.text).split("\n")).map((line) => line.trim()).filter(Boolean);
};

/** Every ability on a card. */
export function abilitiesOf(name: string, faces: Face[]): Ability[] {
  const type = faces.map((face) => face.type).join(" // ");
  const out: Ability[] = [];
  for (const face of faces) {
    const isSpell = /Instant|Sorcery/.test(face.type);
    const lines: string[] = [];
    /** The words each of them comes from. */
    const said: string[] = [];
    const printed = withoutReminders(face.text).split("\n");
    for (const [at, raw] of plain(name, type, face.text).split("\n").entries()) {
      const line = raw.trim();
      if (!line) continue;
      const words = printed[at].replace(/ {2,}/g, " ").trim();
      // What a card lets you choose from belongs to the line that says so.
      if (line.startsWith("•") && lines.length) {
        const head = lines.pop()!;
        const choice = line.slice(1).trim();
        said.push(`${said.pop()} ${words}`);
        lines.push(head.includes("choose") ? `${head.replace(/—+$/, "")} ${choice}` : `${head}. ${choice}`);
      } else {
        lines.push(line.replace(/^(i|ii|iii|iv|v|vi)(, (i|ii|iii|iv|v|vi))* — /, "at the start, "));
        said.push(words);
      }
    }
    for (const [at, line] of lines.entries()) {
      const says = said[at];
      const ability = { ...readAbility(line, isSpell), says };
      out.push(ability);
      // "{1}{B}: Whenever a creature dies this turn, ..." does what its second half says.
      const later = ability.kind === "activated" || ability.kind === "spell" ? line.match(/^[^:"]+: (whenever .+)$/) : null;
      if (later) {
        ability.makes = ability.makes.filter(([event]) => event === "tapped");
        out.push({ ...readAbility(later[1], isSpell), says });
      }
      for (const [, quoted] of line.matchAll(/"([^"]+)"/g)) out.push({ ...readAbility(quoted.trim().replace(/,+$/, ""), isSpell, true), says });
    }
  }
  return out;
}
