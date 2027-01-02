import { act, render } from "@testing-library/react";
import { useEffect } from "react";
import { expect, it, vi } from "vitest";

const session = (token: string, name = "Ann") => ({ access_token: token, user: { id: "u", email: "a@b.c", updated_at: token, user_metadata: { display_name: name } } });
let tell: (event: string, next: unknown) => void = () => {};

vi.mock("../lib/supabaseClient", () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: session("1") } }),
      onAuthStateChange: (listener: typeof tell) => {
        tell = listener;
        return { data: { subscription: { unsubscribe() {} } } };
      },
    },
  },
}));

import { AuthProvider, useAuth } from "./AuthProvider";

it("does not load everything again when the tab comes back into view", async () => {
  const loads = vi.fn();
  function Page() {
    const { user } = useAuth();
    useEffect(() => {
      if (user) loads(user.user_metadata.display_name);
    }, [user]);
    return null;
  }
  render(<AuthProvider><Page /></AuthProvider>);
  await act(async () => {});
  act(() => tell("SIGNED_IN", session("2")));
  expect(loads.mock.calls).toEqual([["Ann"]]);
  act(() => tell("USER_UPDATED", session("3", "Bea")));
  expect(loads.mock.calls).toEqual([["Ann"], ["Bea"]]);
});
