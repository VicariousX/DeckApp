// @vitest-environment jsdom
import { createRef } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DeckBar } from "./DeckBar";

vi.mock("./DeckViewMenu", () => ({ DeckViewMenu: () => null }));
vi.mock("./Button", () => ({ Button: (props: object) => <button {...props} /> }));
vi.mock("./DeckMenu", () => ({ DeckMenu: () => null }));

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(390);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("keeps an empty deck's add field open after its first card on a phone", () => {
  const onAdd = vi.fn();
  const bar = (startOpen: boolean) => (
    <DeckBar
      panel="deck"
      add={{
        query: "Sol Ring", suggestions: [], suggestOpen: false, wrapRef: createRef<HTMLDivElement>(), board: "main",
        searchOpen: false, tokenBusy: false, looking: false, startOpen, focusCall: 0,
        onQuery() {}, onAdd, onPick() {}, onSearch() {}, onBoard() {}, onToggleSearch() {}, onDrawers() {}, onRefreshTokens() {},
      }}
      filter="" onFilter={() => {}} view={{} as never} deck={{ isOwner: false } as never}
      canUndo={false} canRedo={false} onUndo={() => {}} onRedo={() => {}}
    />
  );
  const { rerender } = render(bar(true), { wrapper: MemoryRouter });
  fireEvent.keyDown(screen.getByLabelText("Card name"), { key: "Enter" });
  expect(onAdd).toHaveBeenCalledWith("Sol Ring");
  rerender(bar(false));
  expect(screen.getByLabelText("Card name")).toBeTruthy();
});
