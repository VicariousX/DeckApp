import { useEffect } from "react";

export function setPageTitle(title: string) {
  document.title = title ? `${title} · DeckApp` : "DeckApp";
}

/** Names the browser tab after what is on the page, such as a deck. The route's own name stands until this is known. */
export function usePageTitle(title: string | null | undefined) {
  useEffect(() => {
    if (title) setPageTitle(title);
  }, [title]);
}
