import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { rememberPlace } from "../lib/lastPlace";
import { setPageTitle } from "../lib/pageTitle";
import { placeKey, zoneFor } from "./siteMap";

const TITLES: Record<string, string> = {
  home: "",
  standard: "Search by name",
  simple: "Search with filters",
  advanced: "Search with syntax",
  results: "Search results",
  login: "Account",
};

/** Names the browser tab for each page, and notes the page so signing in can lead back to it. */
export function RouteNotes() {
  const { pathname, search } = useLocation();
  const key = placeKey(pathname, search);
  useEffect(() => {
    const zone = zoneFor(key);
    setPageTitle(TITLES[zone.id] ?? zone.label);
  }, [key]);
  useEffect(() => {
    if (!pathname.startsWith("/login")) rememberPlace(pathname + search);
  }, [pathname, search]);
  return null;
}
