import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FakeSupabase } from "../test/fakeSupabase";

const ME = "11111111-1111-4111-8111-111111111111";
const FRIEND = "22222222-2222-4222-8222-222222222222";
const auth = vi.hoisted(() => ({ user: null as object | null, loading: true }));
vi.mock("../auth/AuthProvider", () => ({ useAuth: () => ({ ...auth }) }));
type Feed = Parameters<typeof import("../services/messageFeed").watchMessages>[0];
const live = vi.hoisted(() => ({ feed: null as unknown, stopped: 0 }));
vi.mock("../services/messageFeed", () => ({
  watchMessages: (feed: unknown) => {
    live.feed = feed;
    return () => {
      live.stopped += 1;
    };
  },
}));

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

describe("live messages", () => {
  const say = (id: string, chat: string, body: string, minute: number) => ({
    id, conversation_id: chat, sender_id: FRIEND, body, created_at: `2026-12-29T10:${String(minute).padStart(2, "0")}:00Z`,
  });
  const feed = () => live.feed as Feed;

  function addChat(id: string, title: string) {
    db.rows("conversations").push({ id, kind: "group", group_id: null, title });
    db.rows("conversation_members").push({ conversation_id: id, user_id: ME }, { conversation_id: id, user_id: FRIEND });
  }

  beforeEach(async () => {
    live.stopped = 0;
    db.before = (request) => (request.table === "friendships" ? { status: 200, body: [] } : undefined);
    db.rows("profiles").push({ id: FRIEND, display_name: "Robin" });
    addChat("one", "First chat");
    addChat("two", "Second chat");
    db.rows("messages").push(say("m1", "one", "Old message", 1));
  });

  it("shows a new message in the open chat once, even if a reload brings it again", async () => {
    render(page("/social?tab=messages"));
    await screen.findByText("Old message");
    const next = say("m2", "one", "Just now", 2);
    db.rows("messages").push(next);
    act(() => feed().onMessage(next));
    expect(screen.getByText("Just now")).toBeTruthy();
    await act(async () => feed().onCatchUp());
    expect(screen.getAllByText("Just now")).toHaveLength(1);
  });

  it("marks another chat as new until it is opened", async () => {
    render(page("/social?tab=messages"));
    await screen.findByText("Old message");
    const next = say("m2", "two", "Over here", 2);
    db.rows("messages").push(next);
    act(() => feed().onMessage(next));
    expect(screen.queryByText("Over here")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Second chat.*New/ }));
    expect(await screen.findByText("Over here")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "First chat" }));
    expect(screen.getByRole("button", { name: "Second chat" })).toBeTruthy();
  });

  it("lists a chat someone else just started", async () => {
    render(page("/social?tab=messages"));
    await screen.findByText("Old message");
    addChat("three", "Third chat");
    act(() => feed().onMessage(say("m3", "three", "Hi", 3)));
    expect(await screen.findByRole("button", { name: /Third chat/ })).toBeTruthy();
  });

  it("fetches what it missed while disconnected, and stops when the page closes", async () => {
    const view = render(page("/social?tab=messages"));
    await screen.findByText("Old message");
    db.rows("messages").push(say("m4", "one", "While you were away", 4));
    act(() => feed().onCatchUp());
    expect(await screen.findByText("While you were away")).toBeTruthy();
    view.unmount();
    expect(live.stopped).toBe(1);
  });
});
