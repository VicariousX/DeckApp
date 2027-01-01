/** What a card's text says about the things an ability touches: "another creature you control". */
export type Who = {
  types?: string[];
  not?: string[];
  subs?: string[];
  colors?: string[];
  /** The card the ability is on, or the one an Aura or Equipment is on. */
  self?: boolean;
  host?: boolean;
  /** Points back at what was named before: "that creature". */
  that?: boolean;
  side?: "you" | "opponent";
  other?: boolean;
  nontoken?: boolean;
  token?: boolean;
  legendary?: boolean;
  nonlegendary?: boolean;
  all?: boolean;
  /** The highest mana value it may have. */
  most?: number;
  /** How the thing gets there, or what sort of change it is. See facts in abilities.ts. */
  exiled?: boolean;
  copy?: boolean;
  again?: boolean;
  more?: boolean;
  maybe?: boolean;
  own?: boolean;
  mill?: boolean;
  cost?: boolean;
  nth?: boolean;
  ability?: boolean;
  spell?: boolean;
};

export const TYPES = ["creature", "artifact", "enchantment", "land", "planeswalker", "instant", "sorcery", "battle"];
const COLORS = ["white", "blue", "black", "red", "green", "colorless", "multicolored"];

/** Every subtype on a card by the end of 2026. Newer ones are learned from the cards that have them. */
const SUBTYPES = new Set(
  `advisor aenar aetherborn alien ally andorian android angel antelope ape archer archon armadillo artificer assassin astartes atog aura aurochs
    avatar azra background badger bajoran barbarian bard basilisk bat bear beast beaver beeble beholder berserker betazoid bird bison boar bobblehead
    bolian book borg brikar bringer brushwagg caitian camel capybara cardassian carrier cartouche case cat cave centaur chimera citizen class cleric
    clown clue cockatrice communicator construct coward coyote crab crocodile curse custodes cyberman cyclops dalek dauthi demigod demon denobulan
    desert detective devil dinosaur djinn doctor dog dragon drake dreadnought drix drone druid dryad dwarf echidna edosian efreet egg elder eldrazi
    elemental elephant elf elk equipment eternal excalbian eye faerie ferengi ferret fish flagbearer food forest fortification fox fractal frog fungus
    gamma gargoyle gate germ giant giraffe gith glimmer gnoll gnome goat goblin god golem gorgon gorn gremlin griffin hag halfling hamster harpy
    hedgehog hellion hero hippo hippogriff hirogen homarid homunculus horror horse human hydra hyena illusion illyrian imp incarnation infinity
    inhuman inkling inquisitor insect island jackal jellyfish juggernaut kangaroo kavu kelpien kirin kithkin klingon knight kobold kor kraken kree
    kwejian lair lamia lammasu lanthanite leech lemur leviathan lhurgoyf licid lizard lobster locus lord manticore masticore medusan melkotian
    mercenary merfolk metathran mine minion minotaur mite mole monger mongoose monk monkey moogle moonfolk mount mountain mouse mutant myr mystic
    nautilus necron nephilim nightmare nightstalker ninja noble noggle nomad nymph ocampa octopus officer ogre ooze orc orgg orion otter ouphe oyster
    pangolin peasant pegasus performer pest phelddagrif phoenix phyrexian pilot pirate plains plan planet plant platypus pony porcupine possum
    powerstone praetor primarch processor rabbit raccoon ranger rat rebel reflection rhino rigger robot rogue romulan room rune sable saga salamander
    samurai sand saproling satyr scarecrow scientist scorpion scout seal serpent shade shaman shapeshifter shark sheep shrine siren skeleton skrull
    skunk slith sliver sloth slug snail snake soldier soltari sorcerer spacecraft spawn specter spellshaper sphere sphinx spider spike spirit sponge
    spy squid squirrel starfish stone surrakar survivor swamp symbiote synth talaxian talosian tamarian tellarite thalakos tholian thopter thrull
    tiefling time tosk tower town toy treasure treefolk tribble trill trilobite troll turtle tyranid unicorn utrom vampire varmint vedalken vehicle
    villain volver vorta vulcan wall walrus warlock warrior weasel weird werewolf whale wizard wolf wolverine wombat worm wraith wurm xindi yeti
    zombie zubera`.split(/\s+/)
);

/** Takes in the subtypes on a type line, so that text naming a brand new one is understood. */
export function learnSubtypes(type: string) {
  for (const face of type.split(" // ")) {
    const [kind, after] = face.split("—");
    if (!after || !/Creature|Artifact|Enchantment|Land|Kindred|Tribal/.test(kind)) continue;
    for (const word of after.toLowerCase().split(/\s+/)) if (/^[a-z]{3,}$/.test(word) && word !== "the" && word !== "and") SUBTYPES.add(word);
  }
}

const PLURALS: [string, string][] = [["ves", "f"], ["ies", "y"], ["es", ""], ["s", ""], ["men", "man"], ["mice", "mouse"]];

/** The subtype a word names, whether it is one of them or several. */
export function subtype(word: string): string | undefined {
  if (SUBTYPES.has(word)) return word;
  for (const [end, one] of PLURALS) {
    const single = word.slice(0, -end.length) + one;
    if (word.endsWith(end) && SUBTYPES.has(single)) return single;
  }
}

const TYPE_WORD = TYPES.map((type) => [type, new RegExp(`(?<!non)\\b${type === "sorcery" ? "sorcer(?:y|ies)" : `${type}s?`}\\b`), new RegExp(`\\bnon-?${type}`)] as const);
const COLOR_WORD = COLORS.map((color) => [color, new RegExp(`(?<!non)\\b${color}\\b`)] as const);

/** Reads one noun phrase. Text is in small letters, with ~ for the card itself. */
export function who(phrase: string): Who {
  const text = ` ${phrase.trim()} `.replace(/\bnon-(?!creature|artifact|enchantment|land|planeswalker|legendary)\w+ /g, "");
  const found: Who = {};
  if (/^ (~|it|itself)( |$|'s)/.test(text)) found.self = true;
  if (/\b(equipped|enchanted) (creature|permanent|artifact|land)/.test(text)) found.host = true;
  if (/^ (that|those|them|they)\b/.test(text)) found.that = true;
  const types = TYPE_WORD.filter(([, is]) => is.test(text)).map(([type]) => type);
  const not = TYPE_WORD.filter(([, , isNot]) => isNot.test(text)).map(([type]) => type);
  const subs = [...new Set((text.match(/[a-z]+/g) ?? []).map(subtype).filter((sub): sub is string => Boolean(sub) && !TYPES.includes(sub!)))];
  const colors = COLOR_WORD.filter(([, is]) => is.test(text)).map(([color]) => color);
  if (types.length) found.types = types;
  if (not.length) found.not = not;
  if (subs.length) found.subs = subs;
  if (colors.length) found.colors = colors;
  if (/\bnonlegendary\b/.test(text)) found.nonlegendary = true;
  else if (/\blegendary\b/.test(text)) found.legendary = true;
  if (/you control|your/.test(text)) found.side = "you";
  else if (/opponents? control|opponent's|defending player|you don't control/.test(text)) found.side = "opponent";
  if (/\b(another|other)\b/.test(text)) found.other = true;
  if (text.includes("nontoken")) found.nontoken = true;
  else if (/\btokens?\b/.test(text)) found.token = true;
  if (/\b(all|each|every)\b/.test(text) || /^ (creatures|artifacts|lands|permanents)/.test(text)) found.all = true;
  const most = text.match(/(mana value|power|toughness) (\d+|x) or (less|greater)/);
  if (most?.[1] === "mana value" && most[3] === "less" && most[2] !== "x") found.most = Number(most[2]);
  return found;
}
