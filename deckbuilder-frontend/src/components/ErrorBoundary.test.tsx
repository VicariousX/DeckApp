import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { ErrorBoundary } from "./ErrorBoundary";

let broken = true;

function Fragile() {
  if (broken) throw new Error("boom");
  return <p>Deck</p>;
}

function Site() {
  const { pathname } = useLocation();
  return (
    <>
      <Link to="/other">Elsewhere</Link>
      <ErrorBoundary place={pathname}>
        <Routes>
          <Route path="/" element={<p>Front page</p>} />
          <Route path="/deck" element={<Fragile />} />
          <Route path="/other" element={<p>Other page</p>} />
        </Routes>
      </ErrorBoundary>
    </>
  );
}

beforeEach(() => {
  broken = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const open = () => render(<MemoryRouter initialEntries={["/deck"]}><Site /></MemoryRouter>);

it("shows a message in place of a crashed page and keeps what is around it", () => {
  open();
  expect(screen.getByRole("alert").textContent).toContain("Something went wrong");
  expect(screen.getByText("Elsewhere")).toBeTruthy();
});

it("brings the page back when trying again works", () => {
  open();
  broken = false;
  fireEvent.click(screen.getByText("Try again"));
  expect(screen.getByText("Deck")).toBeTruthy();
});

it("clears when the person goes somewhere else", () => {
  open();
  fireEvent.click(screen.getByText("Elsewhere"));
  expect(screen.getByText("Other page")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("leads home", () => {
  open();
  fireEvent.click(screen.getByText("Home"));
  expect(screen.getByText("Front page")).toBeTruthy();
});

it("works around the whole app, where there is no router", () => {
  render(<ErrorBoundary outermost><Fragile /></ErrorBoundary>);
  expect(screen.getByText("Home").getAttribute("href")).toBe("/");
});
