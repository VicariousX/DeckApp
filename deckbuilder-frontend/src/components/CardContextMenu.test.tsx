import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { CardContextMenu } from "./CardContextMenu";

vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ user: null, loading: false }) }));

const quantity = vi.fn<(delta: number) => void>();

function Menu() {
  const [open, setOpen] = useState(true);
  if (!open) return <p>closed</p>;
  return (
    <CardContextMenu x={0} y={0} target={{ scryfallId: "s", name: "Sol Ring" }} quantity={2} tier={3} onQty={quantity} onTier={quantity} onClose={() => setOpen(false)} onEnhance={() => {}} onOpenModal={() => {}} />
  );
}

beforeEach(() => {
  quantity.mockClear();
  render(<Menu />, { wrapper: MemoryRouter });
});

function type(label: string, text: string) {
  const field = screen.getByLabelText<HTMLInputElement>(label);
  field.focus();
  fireEvent.change(field, { target: { value: text } });
  return field;
}

it("takes a typed quantity with Enter and keeps the menu open", () => {
  fireEvent.keyDown(type("Quantity", "17"), { key: "Enter" });
  expect(quantity.mock.calls).toEqual([[15]]);
  expect(screen.getByRole("menu")).toBeTruthy();
});

it("saves a typed number when the menu is closed by a click beside it", () => {
  type("Tier", "1");
  fireEvent.mouseDown(document.body);
  expect(quantity.mock.calls).toEqual([[-2]]);
  expect(screen.getByText("closed")).toBeTruthy();
});

it("puts the old number back on Escape, without closing the menu", () => {
  const field = type("Quantity", "9");
  fireEvent.keyDown(field, { key: "Escape" });
  expect(quantity).not.toHaveBeenCalled();
  expect(field.value).toBe("2");
  expect(screen.getByRole("menu")).toBeTruthy();
});
