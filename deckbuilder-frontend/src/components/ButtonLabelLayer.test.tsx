import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ButtonLabelLayer } from "./ButtonLabelLayer";
import { DEFAULT_WEIGHTS, applyButtonWeights } from "../theme/buttons";

const state = { labelMode: false, labels: { "/drawers::::Export": "primary" }, setButtonLabel: () => {} };
vi.mock("../theme/ThemeProvider", () => ({ useButtonLabels: () => state }));

afterEach(cleanup);

function Page({ busy }: { busy: boolean }) {
  return (
    <MemoryRouter initialEntries={["/drawers"]}>
      <button type="button" className={busy ? "weight-support busy" : "weight-support"}>Export</button>
      <button type="button" className="weight-support">Filter</button>
      <ButtonLabelLayer />
    </MemoryRouter>
  );
}

it("keeps a chosen level on a page's own buttons after labeling is turned off", async () => {
  const { rerender } = render(<Page busy={false} />);
  expect(screen.getByText("Export").className).toBe("weight-primary");
  expect(screen.getByText("Filter").className).toBe("weight-support");
  rerender(<Page busy />);
  await waitFor(() => expect(screen.getByText("Export").className).toBe("busy weight-primary"));
});

it("gives tabs and chips the shape of the support buttons", () => {
  const { support } = DEFAULT_WEIGHTS;
  applyButtonWeights({ ...DEFAULT_WEIGHTS, support: { ...support, rest: { ...support.rest, shape: "pill" } } });
  expect(document.documentElement.style.getPropertyValue("--choice-radius")).toBe("999px");
  applyButtonWeights(DEFAULT_WEIGHTS);
  expect(document.documentElement.style.getPropertyValue("--choice-radius")).toBe("8px");
});
