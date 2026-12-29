import { BrowserRouter, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { ButtonLabelLayer } from "./components/ButtonLabelLayer";
import { RouteNotes } from "./layout/RouteNotes";
import { RouteStage } from "./layout/RouteStage";
import { fetchDeckIdentity } from "./services/deckService";
import { paletteFromIdentity } from "./theme/themes";
import { useTheme } from "./theme/ThemeProvider";
import "./index.css";

function DeckThemeBridge() {
  const { pathname } = useLocation();
  const { deckOverride, setDeckColors } = useTheme();

  useEffect(() => {
    const match = pathname.match(/^\/(?:deck|play)\/([^/]+)/);
    if (!deckOverride || !match) {
      setDeckColors(null);
      return;
    }
    const deckId = match[1];
    let cancel = false;
    const apply = (colors: string[] | null, known: boolean) => {
      if (cancel) return;
      setDeckColors(paletteFromIdentity(colors, known));
    };
    const onIdentity = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; colors?: string[] | null; known?: boolean }>).detail;
      if (!detail || detail.id !== deckId) return;
      apply(detail.colors ?? [], detail.known !== false);
    };
    window.addEventListener("deckapp-identity", onIdentity);
    void fetchDeckIdentity(deckId).then((row) => {
      if (!row) return;
      apply(row.colors, row.known);
    });
    return () => {
      cancel = true;
      window.removeEventListener("deckapp-identity", onIdentity);
    };
  }, [pathname, deckOverride, setDeckColors]);

  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <DeckThemeBridge />
      <RouteNotes />
      <RouteStage />
      <ButtonLabelLayer />
    </BrowserRouter>
  );
}