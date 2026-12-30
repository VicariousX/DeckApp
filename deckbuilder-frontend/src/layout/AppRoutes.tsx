import { Navigate, Route, Routes, useSearchParams, type Location } from "react-router-dom";
import { AppShell } from "./AppShell";
import { LandingPage } from "../pages/LandingPage";
import { SearchPage } from "../pages/SearchPage";
import { SearchResultsPage } from "../pages/SearchResultsPage";
import { LoginPage } from "../pages/LoginPage";
import { PublicDecksPage } from "../pages/PublicDecksPage";
import { MyDecksPage } from "../pages/MyDecksPage";
import { DeckBuilderPage } from "../pages/DeckBuilderPage";
import { CardPage } from "../pages/CardPage";
import { DrawersPage } from "../pages/DrawersPage";
import { CombosPage } from "../pages/CombosPage";
import { FormatsPage } from "../pages/FormatsPage";
import { CollectionsPage } from "../pages/CollectionsPage";
import { BranchToolPage } from "../pages/BranchToolPage";
import { ProxySetPage } from "../pages/ProxySetPage";
import { MarkCatalogPage } from "../pages/MarkCatalogPage";
import { PlaytestPage } from "../pages/PlaytestPage";
import { SocialPage } from "../pages/SocialPage";
import { NotFoundPage } from "../pages/NotFoundPage";

function SimpleSearchRedirect() {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.set("mode", "simple");
  return <Navigate to={{ pathname: "/search", search: next.toString() }} replace />;
}

function ExploreRedirect() {
  return <Navigate to="/search?mode=explore" replace />;
}

/** One routed tree. Pass a frozen location to keep a page mounted during a flight. */
export function AppRoutes({ location }: { location: Location }) {
  return (
    <Routes location={location}>
      <Route path="/" element={<LandingPage />} />
      <Route element={<AppShell />}>
        <Route path="/search" element={<SearchPage />} />
        <Route path="/feed" element={<ExploreRedirect />} />
        <Route path="/search/simple" element={<SimpleSearchRedirect />} />
        <Route path="/search/results" element={<SearchResultsPage />} />
        <Route path="/card/:id" element={<CardPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/decks" element={<PublicDecksPage />} />
        <Route path="/my-decks" element={<MyDecksPage />} />
        <Route path="/drawers" element={<DrawersPage />} />
        <Route path="/combos" element={<CombosPage />} />
        <Route path="/formats" element={<FormatsPage />} />
        <Route path="/collections" element={<CollectionsPage />} />
        <Route path="/social" element={<SocialPage />} />
        <Route path="/deck/:id" element={<DeckBuilderPage />} />
        <Route path="/deck/:id/branches" element={<BranchToolPage />} />
        <Route path="/play/:id" element={<PlaytestPage />} />
        <Route path="/proxy-set" element={<ProxySetPage />} />
        <Route path="/marks" element={<MarkCatalogPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
