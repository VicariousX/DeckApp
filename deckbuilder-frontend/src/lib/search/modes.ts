/** The search modes, in the order they are shown everywhere. The ids are in saved links, so they keep their old names. */
export const SEARCH_MODES = [
  { id: "standard", label: "Name", blurb: "Look up a card by name", to: "/search?mode=standard" },
  { id: "simple", label: "Filters", blurb: "Pick colors, types, and text", to: "/search?mode=simple" },
  { id: "advanced", label: "Syntax", blurb: "Write a Scryfall query", to: "/search?mode=advanced" },
  { id: "marks", label: "Marks", blurb: "Browse what cards do", to: "/search?mode=marks" },
  { id: "explore", label: "Explore", blurb: "Scroll through a mix of cards", to: "/search?mode=explore" },
] as const;

export type SearchModeId = (typeof SEARCH_MODES)[number]["id"];
