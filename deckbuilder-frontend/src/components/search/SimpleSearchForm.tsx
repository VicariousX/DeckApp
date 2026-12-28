import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { renderManaSymbol } from "../../utils/symbols";
import {
  buildSimpleQuery,
  type Color,
  type IdLogic,
  type Logic,
  type SimpleState,
  type StatChip,
  type StatField,
  type StatOp,
} from "../../lib/search/simpleQuery";
import { MechanicPicker } from "./MechanicPicker";
import { Button } from "../Button";
import form from "../../pages/LoginPage.module.css";
import styles from "./SimpleSearchForm.module.css";

const COLORS = ["W", "U", "B", "R", "G", "C"] as const;
const COLOR_NAMES: Record<Color, string> = { W: "White", U: "Blue", B: "Black", R: "Red", G: "Green", C: "Colorless" };

const SUPERTYPES = ["Basic", "Legendary", "Ongoing", "Snow", "World", "Elite", "Host", "Token"];
const CARD_TYPES = [
  "Artifact", "Battle", "Conspiracy", "Creature", "Dungeon", "Enchantment",
  "Instant", "Kindred", "Land", "Phenomenon", "Plane", "Planeswalker",
  "Scheme", "Sorcery", "Tribal", "Vanguard",
];
const SUBTYPES = [
  "Advisor", "Aetherborn", "Alien", "Ally", "Angel", "Antelope", "Ape",
  "Archer", "Archon", "Army", "Artificer", "Assassin", "Assembly-Worker",
  "Atog", "Aurochs", "Avatar", "Azra", "Badger", "Barbarian", "Bard",
  "Basilisk", "Bat", "Bear", "Beast", "Beeble", "Beholder", "Berserker",
  "Bird", "Blinkmoth", "Boar", "Bringer", "Brushwagg", "Camarid", "Camel",
  "Caribou", "Carrier", "Cat", "Centaur", "Cephalid", "Chimera", "Citizen",
  "Cleric", "Cockatrice", "Construct", "Coward", "Crab", "Crocodile",
  "Cyclops", "Dauthi", "Demigod", "Demon", "Deserter", "Devil", "Dinosaur",
  "Djinn", "Dog", "Dragon", "Drake", "Dreadnought", "Drone", "Druid",
  "Dryad", "Dwarf", "Efreet", "Egg", "Elder", "Eldrazi", "Elemental",
  "Elephant", "Elf", "Elk", "Eye", "Faerie", "Ferret", "Fish", "Flagbearer",
  "Fox", "Fractal", "Frog", "Fungus", "Gargoyle", "Germ", "Giant", "Gith",
  "Gnoll", "Gnome", "Goat", "Goblin", "God", "Golem", "Gorgon", "Graveborn",
  "Gremlin", "Griffin", "Hag", "Halfling", "Hamster", "Harpy", "Hellion",
  "Hippo", "Hippogriff", "Homarid", "Homunculus", "Horror", "Horse", "Human",
  "Hydra", "Hyena", "Illusion", "Imp", "Incarnation", "Inkling", "Insect",
  "Jackal", "Jellyfish", "Juggernaut", "Kavu", "Kirin", "Kithkin", "Knight",
  "Kobold", "Kor", "Kraken", "Lamia", "Lammasu", "Leech", "Leviathan",
  "Lhurgoyf", "Licid", "Lizard", "Manticore", "Masticore", "Mercenary",
  "Merfolk", "Metathran", "Minion", "Minotaur", "Mole", "Monger", "Mongoose",
  "Monk", "Monkey", "Moonfolk", "Mouse", "Mutant", "Myr", "Mystic", "Naga",
  "Nautilus", "Nephilim", "Nightmare", "Nightstalker", "Ninja", "Noble",
  "Noggle", "Nomad", "Nymph", "Octopus", "Ogre", "Ooze", "Orb", "Orc",
  "Orgg", "Otter", "Ouphe", "Ox", "Oyster", "Pangolin", "Peasant", "Pegasus",
  "Pentavite", "Pest", "Phelddagrif", "Phoenix", "Phyrexian", "Pilot",
  "Pincher", "Pirate", "Plant", "Praetor", "Prism", "Processor", "Rabbit",
  "Raccoon", "Ranger", "Rat", "Rebel", "Reflection", "Rhino", "Rigger",
  "Rogue", "Sable", "Salamander", "Samurai", "Sand", "Saproling", "Satyr",
  "Scarecrow", "Scion", "Scorpion", "Scout", "Serf", "Serpent", "Servo",
  "Shade", "Shaman", "Shapeshifter", "Shark", "Sheep", "Siren", "Skeleton",
  "Slith", "Sliver", "Slug", "Snake", "Soldier", "Soltari", "Spawn",
  "Specter", "Spellshaper", "Sphinx", "Spider", "Spike", "Spirit", "Splinter",
  "Sponge", "Squid", "Squirrel", "Starfish", "Surrakar", "Survivor", "Tentacle",
  "Tetravite", "Thalakos", "Thopter", "Thrull", "Tiefling", "Treefolk",
  "Trilobite", "Triskelavite", "Troll", "Turtle", "Unicorn", "Vampire",
  "Vedalken", "Viashino", "Volver", "Wall", "Warlock", "Warrior", "Weird",
  "Werewolf", "Whale", "Wizard", "Wolf", "Wolverine", "Wombat", "Worm",
  "Wraith", "Wurm", "Yeti", "Zombie", "Zubera",
  "Aura", "Cartouche", "Class", "Curse", "Rune", "Saga", "Shard", "Shrine",
  "Background", "Case", "Lesson", "Role", "Vehicle", "Equipment", "Fortification",
  "Clue", "Food", "Gold", "Treasure", "Blood", "Powerstone", "Map",
  "Plains", "Island", "Swamp", "Mountain", "Forest", "Desert", "Gate",
  "Lair", "Locus", "Mine", "Power-Plant", "Tower", "Urza's",
  "Arcane", "Trap",
];
const TYPE_OPTIONS = [...SUPERTYPES, ...CARD_TYPES, ...SUBTYPES];


const STAT_LABELS: Record<StatField, string> = { mv: "MV", edhrec: "EDHREC" };
const statLabel = (s: StatChip) => `${STAT_LABELS[s.field]} ${s.op} ${s.value}`;

/** Moves a value one step: off, included, excluded, off. */
function cycle<T>(value: T, included: T[], excluded: T[]): [T[], T[]] {
  if (included.includes(value)) return [included.filter((x) => x !== value), [...excluded, value]];
  if (excluded.includes(value)) return [included, excluded.filter((x) => x !== value)];
  return [[...included, value], excluded];
}

/** Moves a chip between included and excluded. */
function flip<T>(value: T, included: T[], excluded: T[]): [T[], T[]] {
  return included.includes(value)
    ? [included.filter((x) => x !== value), [...excluded, value]]
    : [[...included, value], excluded.filter((x) => x !== value)];
}

/** The Simple search filters, on the search page and (`compact`) in the deck builder. */
export function SimpleSearchForm({
  onSearch,
  initial,
  commanderIdentity,
  compact = false,
}: {
  onSearch: (query: string, state: SimpleState) => void;
  initial?: SimpleState | null;
  commanderIdentity?: string;
  compact?: boolean;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [nameNot, setNameNot] = useState(initial?.nameNot ?? false);
  const [idColors, setIdColors] = useState<Color[]>(initial?.idColors ?? []);
  const [idColorsNot, setIdColorsNot] = useState<Color[]>(initial?.idColorsNot ?? []);
  const [idLogic, setIdLogic] = useState<IdLogic>(initial?.idLogic ?? "and");
  const [applyIdentity, setApplyIdentity] = useState(false);
  const [cardColors, setCardColors] = useState<Color[]>(initial?.cardColors ?? []);
  const [cardColorsNot, setCardColorsNot] = useState<Color[]>(initial?.cardColorsNot ?? []);
  const [cardLogic, setCardLogic] = useState<Logic>(initial?.cardLogic ?? "and");
  const [typeQuery, setTypeQuery] = useState("");
  const [types, setTypes] = useState<string[]>(initial?.types ?? []);
  const [typesNot, setTypesNot] = useState<string[]>(initial?.typesNot ?? []);
  const [typeLogic, setTypeLogic] = useState<Logic>(initial?.typeLogic ?? "and");
  const [commander, setCommander] = useState<"any" | "yes" | "no">(
    initial?.isCommander ? "yes" : initial?.notCommander ? "no" : "any"
  );
  const [oracleInput, setOracleInput] = useState("");
  const [oracle, setOracle] = useState<string[]>(initial?.oracle ?? []);
  const [oracleNot, setOracleNot] = useState<string[]>(initial?.oracleNot ?? []);
  const [oracleLogic, setOracleLogic] = useState<Logic>(initial?.oracleLogic ?? "and");
  const [statField, setStatField] = useState<StatField>("mv");
  const [statOp, setStatOp] = useState<StatOp>("=");
  const [statValue, setStatValue] = useState("");
  const [stats, setStats] = useState<StatChip[]>(initial?.stats ?? []);
  const [mechanics, setMechanics] = useState<string[]>(
    initial?.mechanics?.length ? initial.mechanics : initial?.mechanic ? [initial.mechanic] : []
  );

  const typeMatches = useMemo(() => {
    const q = typeQuery.trim().toLowerCase();
    if (!q) return [];
    return TYPE_OPTIONS.filter((t) => t.toLowerCase().includes(q) && !types.includes(t) && !typesNot.includes(t)).slice(0, 10);
  }, [typeQuery, types, typesNot]);

  function addType(t: string) {
    setTypes([...types, t]);
    setTypeQuery("");
  }

  function addOracle() {
    const t = oracleInput.trim();
    if (!t || oracle.includes(t) || oracleNot.includes(t)) return;
    setOracle([...oracle, t]);
    setOracleInput("");
  }

  function addStat() {
    const value = Number(statValue);
    if (!statValue.trim() || !Number.isFinite(value)) return;
    const chip = { field: statField, op: statOp, value };
    if (!stats.some((s) => statLabel(s) === statLabel(chip))) setStats([...stats, chip]);
    setStatValue("");
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const state: SimpleState = {
      name, nameNot, idColors, idColorsNot, idLogic, cardColors, cardColorsNot, cardLogic, types, typesNot, typeLogic,
      isCommander: commander === "yes", notCommander: commander === "no",
      oracle, oracleNot, oracleLogic, stats, mechanic: "", mechanics,
    };
    const identity = applyIdentity && commanderIdentity ? commanderIdentity : "";
    const query = [buildSimpleQuery(state), identity].filter(Boolean).join(" ");
    if (query) onSearch(query, state);
  }

  return (
    <form onSubmit={submit} className={compact ? `${styles.form} ${styles.compact}` : styles.form}>
      <p className={styles.hint}>Tap a color or a chip again to exclude it.</p>
      <section>
        <div className={styles.head}>
          <span className={form.label}>Name</span>
          <Segments label="Name match" value={nameNot ? "not" : "has"} onChange={(v) => setNameNot(v === "not")} options={["has", "not"]} />
        </div>
        <input
          className={form.input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={nameNot ? "Leave out names with…" : "Card name…"}
          aria-label="Card name"
        />
      </section>

      <ColorRow
        label="Color identity"
        included={idColors}
        excluded={idColorsNot}
        onToggle={(c) => {
          const [yes, no] = cycle(c, idColors, idColorsNot);
          setIdColors(yes);
          setIdColorsNot(no);
        }}
      >
        <Segments
          label="Color identity logic"
          value={idLogic}
          onChange={setIdLogic}
          options={["and", "or", "commander"]}
          labels={{ commander: compact ? "Cmd" : "Commander's" }}
        />
        {commanderIdentity ? (
          <button
            type="button"
            aria-pressed={applyIdentity}
            className={applyIdentity ? styles.flagOn : styles.flag}
            onClick={() => setApplyIdentity((v) => !v)}
          >
            Apply commander ID
          </button>
        ) : null}
      </ColorRow>

      <ColorRow
        label="Card color"
        included={cardColors}
        excluded={cardColorsNot}
        onToggle={(c) => {
          const [yes, no] = cycle(c, cardColors, cardColorsNot);
          setCardColors(yes);
          setCardColorsNot(no);
        }}
      >
        <Segments label="Card color logic" value={cardLogic} onChange={setCardLogic} options={["and", "or"]} />
      </ColorRow>

      <section>
        <div className={styles.head}>
          <span className={form.label}>Type</span>
          <Segments label="Type logic" value={typeLogic} onChange={setTypeLogic} options={["and", "or"]} />
          <span className={styles.aside}>
            <span className={form.label}>Commander</span>
            <Segments
              label="Can be a commander"
              value={commander}
              onChange={setCommander}
              options={["any", "yes", "no"]}
            />
          </span>
        </div>
        <div className={styles.typeBox}>
          <input
            className={form.input}
            value={typeQuery}
            onChange={(e) => setTypeQuery(e.target.value)}
            placeholder={compact ? "Type…" : "Add a type, supertype, or subtype…"}
            aria-label="Add a type"
            autoComplete="off"
          />
          {typeMatches.length > 0 && (
            <div className={styles.menu}>
              {typeMatches.map((t) => (
                <Button key={t} type="button" level="plain" className={form.typeHit} onClick={() => addType(t)}>
                  {t}
                </Button>
              ))}
            </div>
          )}
        </div>
        <ChipRow
          included={types}
          excluded={typesNot}
          onChange={(yes, no) => {
            setTypes(yes);
            setTypesNot(no);
          }}
        />
      </section>

      <section>
        <div className={styles.head}>
          <span className={form.label}>Oracle text</span>
          <Segments label="Oracle text logic" value={oracleLogic} onChange={setOracleLogic} options={["and", "or"]} />
        </div>
        <div className={styles.joined}>
          <textarea
            className={form.input}
            value={oracleInput}
            onChange={(e) => {
              setOracleInput(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${e.target.scrollHeight}px`;
            }}
            placeholder={compact ? "Oracle text…" : "Add a text phrase…"}
            aria-label="Add an oracle phrase"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                addOracle();
              }
            }}
          />
          <button type="button" className={styles.add} onClick={addOracle} aria-label="Add oracle phrase">
            +
          </button>
        </div>
        <ChipRow
          included={oracle}
          excluded={oracleNot}
          onChange={(yes, no) => {
            setOracle(yes);
            setOracleNot(no);
          }}
        />
      </section>

      <section>
        <div className={styles.head}>
          <span className={form.label}>Value</span>
          <CycleBtn value={statField} options={["mv", "edhrec"]} labels={STAT_LABELS} onChange={setStatField} />
          <CycleBtn value={statOp} options={["=", "<=", ">=", "<", ">", "!="]} onChange={setStatOp} />
          <div className={styles.joined}>
            <div className={styles.stepper}>
              <button type="button" aria-label="Decrease" onClick={() => setStatValue(String(Math.max(0, Number(statValue || 0) - 1)))}>
                −
              </button>
              <input type="number" value={statValue} onChange={(e) => setStatValue(e.target.value)} placeholder="0" aria-label="Value" />
              <button type="button" aria-label="Increase" onClick={() => setStatValue(String(Number(statValue || 0) + 1))}>
                +
              </button>
            </div>
            <button type="button" className={styles.add} onClick={addStat} aria-label="Add value">
              +
            </button>
          </div>
        </div>
        <ChipRow
          included={stats.filter((s) => !s.not).map(statLabel)}
          excluded={stats.filter((s) => s.not).map(statLabel)}
          onChange={(yes, no) =>
            setStats(
              stats
                .filter((s) => yes.includes(statLabel(s)) || no.includes(statLabel(s)))
                .map((s) => ({ ...s, not: no.includes(statLabel(s)) }))
            )
          }
        />
      </section>

      <section>
        <div className={styles.head}>
          <span className={form.label}>Mechanic</span>
        </div>
        <MechanicPicker value={mechanics} onChange={setMechanics} />
      </section>

      <Button type="submit" level="primary" className={form.primaryBtn}>
        Search
      </Button>
    </form>
  );
}

function ColorRow({
  label,
  included,
  excluded,
  onToggle,
  children,
}: {
  label: string;
  included: Color[];
  excluded: Color[];
  onToggle: (c: Color) => void;
  children: ReactNode;
}) {
  return (
    <section role="group" aria-label={label}>
      <div className={styles.head}>
        <span className={form.label}>{label}</span>
        {children}
      </div>
      <div className={styles.colors}>
        {COLORS.map((c) => {
          const state = included.includes(c) ? "included" : excluded.includes(c) ? "excluded" : "off";
          return (
            <button
              key={c}
              type="button"
              data-state={state}
              className={styles.color}
              onClick={() => onToggle(c)}
              aria-label={state === "off" ? COLOR_NAMES[c] : `${COLOR_NAMES[c]}, ${state}`}
              aria-pressed={state !== "off"}
            >
              {renderManaSymbol(`{${c}}`, 20)}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function Segments<L extends string>({
  label,
  value,
  onChange,
  options,
  labels,
}: {
  label: string;
  value: L;
  onChange: (v: L) => void;
  options: readonly L[];
  labels?: Partial<Record<L, string>>;
}) {
  return (
    <span className={styles.segments} role="group" aria-label={label}>
      {options.map((v) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {labels?.[v] ?? v}
        </button>
      ))}
    </span>
  );
}

function CycleBtn<T extends string>({
  value,
  options,
  labels,
  onChange,
}: {
  value: T;
  options: readonly T[];
  labels?: Record<T, string>;
  onChange: (v: T) => void;
}) {
  return (
    <button
      type="button"
      className={styles.cycle}
      onClick={() => onChange(options[(options.indexOf(value) + 1) % options.length])}
    >
      {labels?.[value] ?? value}
    </button>
  );
}

function ChipRow({
  included,
  excluded,
  onChange,
}: {
  included: string[];
  excluded: string[];
  onChange: (included: string[], excluded: string[]) => void;
}) {
  const items = [...included, ...excluded];
  if (!items.length) return null;
  return (
    <div className={styles.chips}>
      {items.map((item) => {
        const not = excluded.includes(item);
        return (
          <span key={item} className={styles.chip} data-state={not ? "excluded" : "included"}>
            <button
              type="button"
              aria-label={`${item}, ${not ? "excluded" : "included"}`}
              title={not ? "Include" : "Exclude"}
              onClick={() => onChange(...flip(item, included, excluded))}
            >
              {not ? `Not ${item}` : item}
            </button>
            <button
              type="button"
              aria-label={`Remove ${item}`}
              onClick={() => onChange(included.filter((x) => x !== item), excluded.filter((x) => x !== item))}
            >
              ×
            </button>
          </span>
        );
      })}
    </div>
  );
}
