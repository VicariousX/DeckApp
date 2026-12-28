import type { Clause } from "../lib/search/syntaxModel";

export type SavedToken = {
  id: string;
  label: string;
  clause: Clause;
  savedAt: number;
};

export type SavedSearch = {
  id: string;
  name: string;
  query: string;
  savedAt: number;
};
