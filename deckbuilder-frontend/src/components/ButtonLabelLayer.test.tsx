import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ButtonLabelLayer } from "./ButtonLabelLayer";

const state = { labelMode: false, labels: { "/drawers::::Export": "main" }, setButtonLabel: () => {} };
vi.mock("../theme/ThemeProvider", () => ({ useButtonLabels: () => state }));

afterEach(cleanup);

function Page({ busy }: { busy: boolean }) {
  return (
    <MemoryRouter initialEntries={["/drawers"]}>
      <button type="button" className={busy ? "btn-action busy" : "btn-action"}>Export</button>
      <button type="button" className="btn-action">Filter</button>
      <ButtonLabelLayer />
    </MemoryRouter>
  );
}

it("keeps a chosen type on a page's own buttons after labeling is turned off", async () => {
  const { rerender } = render(<Page busy={false} />);
  expect(screen.getByText("Export").className).toBe("btn-main");
  expect(screen.getByText("Filter").className).toBe("btn-action");
  rerender(<Page busy />);
  await waitFor(() => expect(screen.getByText("Export").className).toBe("busy btn-main"));
});
