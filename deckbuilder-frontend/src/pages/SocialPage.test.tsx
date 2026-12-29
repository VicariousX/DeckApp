import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FakeSupabase } from "../test/fakeSupabase";

const ME = "11111111-1111-4111-8111-111111111111";
const FRIEND = "22222222-2222-4222-8222-222222222222";
const auth = vi.hoisted(() => ({ user: null as object | null, loading: true }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ ...auth }) }));

import { SocialPage } from "./SocialPage";

let db: FakeSupabase;
const user = { id: ME, email: "me@example.com", user_metadata: { display_name: "Me" } };

function page(path: string) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/social" element={<SocialPage />} />
        <Route path="/login" element={<p>Login page</p>} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  db = new FakeSupabase();
  vi.stubGlobal("fetch", db.fetch);
  auth.user = user;
  auth.loading = false;
});

describe("opening Sleeves from a direct link", () => {
  it("waits for the account, then shows the page", async () => {
    auth.user = null;
    auth.loading = true;
    const view = render(page("/social?tab=sleeves"));
    auth.user = user;
    auth.loading = false;
    view.rerender(page("/social?tab=sleeves"));
    expect(await screen.findByRole("heading", { name: "Sleeves" })).toBeTruthy();
  });

  it("sends a signed-out visitor to the login page", () => {
    auth.user = null;
    render(page("/social?tab=sleeves"));
    expect(screen.getByText("Login page")).toBeTruthy();
  });
});

describe("starting a chat", () => {
  beforeEach(() => {
    db.before = async (request) => {
      if (request.table === "friendships") return { status: 200, body: [] };
      if (request.table === "profiles" && request.params.has("display_name")) {
        return { status: 200, body: [{ id: FRIEND, display_name: "Robin" }] };
      }
    };
  });

  async function pressMessage() {
    render(page("/social"));
    fireEvent.change(screen.getByPlaceholderText("Look up a player"), { target: { value: "rob" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(await screen.findByRole("button", { name: "Message" }));
  }

  it("opens the new chat, named after the other player", async () => {
    const setup = db.before;
    db.before = async (request) => {
      if (request.table !== "start_dm") return setup(request);
      db.rows("profiles").push({ id: FRIEND, display_name: "Robin" });
      db.rows("conversations").push({ id: "chat", kind: "dm", group_id: null, title: "" });
      db.rows("conversation_members").push({ conversation_id: "chat", user_id: ME }, { conversation_id: "chat", user_id: FRIEND });
      return { status: 200, body: "chat" };
    };
    await pressMessage();
    expect(await screen.findByRole("button", { name: "Robin" })).toBeTruthy();
    expect(db.log.find((item) => item.table === "start_dm")?.body).toEqual({ other_user: FRIEND });

    fireEvent.change(screen.getByPlaceholderText("Write a message"), { target: { value: "Hello" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Hello")).toBeTruthy();
    expect(db.rows("messages")[0]).toMatchObject({ conversation_id: "chat", sender_id: ME, body: "Hello" });
  });

  it("says why when the chat cannot be opened", async () => {
    const setup = db.before;
    db.before = async (request) =>
      request.table === "start_dm"
        ? { status: 400, body: { code: "P0002", message: "That player was not found.", details: null, hint: null } }
        : setup(request);
    await pressMessage();
    await waitFor(() => expect(screen.getByText("That player was not found.")).toBeTruthy());
  });
});
