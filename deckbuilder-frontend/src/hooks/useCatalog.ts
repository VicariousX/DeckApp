import { useSyncExternalStore } from "react";
import { catalogVersion, onCatalogChanged } from "../lib/mechanics/catalog";

/** Draws again when the mark catalog changes. The number it returns belongs in the deps of a memo that reads the catalog. */
export const useCatalog = () => useSyncExternalStore(onCatalogChanged, catalogVersion);
