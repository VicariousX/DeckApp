import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ThemeProvider } from "../theme/ThemeProvider";
import { AppShell } from "./AppShell";

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: { id: "u1", email: "a@b.test" }, loading: false }) }));
vi.mock("../components/AmbientBackdrop", () => ({ AmbientBackdrop: () => null }));
vi.mock("../components/SettingsDrawer", () => ({ SettingsButton: () => null, SettingsDrawer: () => null }));

function Where() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

function open(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <ThemeProvider>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<Where />} />
          </Route>
        </Routes>
      </ThemeProvider>
    </MemoryRouter>
  );
}

const tab = (name: string) => within(screen.getByRole("navigation", { name: "Mobile" })).getByRole("button", { name });
/** The header holds the desktop copy of each menu, so look only at the sheet above the tab bar. */
const sheet = () => within(screen.getByRole("navigation", { name: "Mobile" }).parentElement!);
const here = () => screen.getByRole("status").textContent;

describe("Mobile tab bar", () => {
  it.each([
    ["/combos", "My", "Decks", "/my-decks"],
    ["/my-decks", "My", "Combos", "/combos"],
    ["/decks", "Community", "Formats", "/formats"],
    ["/search?mode=standard", "Search", "Advanced", "/search?mode=advanced"],
  ])("moves from %s with %s, then %s", (from, name, item, to) => {
    open(from);
    fireEvent.click(tab(name));
    fireEvent.click(sheet().getByRole("menuitem", { name: item }));
    expect(here()).toBe(to);
    expect(sheet().queryByRole("menu")).toBeNull();
  });

  it("marks only the page you are on", () => {
    open("/search?mode=standard");
    fireEvent.click(tab("Search"));
    const marked = sheet().getAllByRole("menuitem").filter((item) => item.getAttribute("aria-current"));
    expect(marked.map((item) => item.textContent)).toEqual(["Standard"]);
  });

  it("closes the menu on a second tap and swaps it for another tab", () => {
    open("/combos");
    fireEvent.click(tab("My"));
    fireEvent.click(tab("Community"));
    expect(sheet().queryByRole("menuitem", { name: "Combos" })).toBeNull();
    expect(sheet().getByRole("menuitem", { name: "Formats" })).toBeTruthy();
    fireEvent.click(tab("Community"));
    expect(sheet().queryByRole("menu")).toBeNull();
  });
});
