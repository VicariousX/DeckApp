import { supabase } from "../lib/supabaseClient";
import type { Message } from "./socialService";

type Handlers = {
  /** A message was written in one of the reader's chats, by them or anyone else. */
  onMessage: (message: Message) => void;
  /** Messages may have been missed: the feed just connected, or the tab came back into view. */
  onCatchUp: () => void;
};

/**
 * Listens for new messages in every chat the signed-in reader belongs to.
 * Needs supabase/migrations/20261230_live_messages.sql. Returns a function that stops it.
 */
export function watchMessages({ onMessage, onCatchUp }: Handlers): () => void {
  // A fresh name each time, because a channel being closed cannot be listened to again.
  const channel = supabase
    .channel(`messages:${crypto.randomUUID()}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (change) => onMessage(change.new as Message))
    .subscribe((status) => {
      if (status === "SUBSCRIBED") onCatchUp();
    });
  // Phones drop the connection in the background without saying so.
  const onVisible = () => {
    if (document.visibilityState === "visible") onCatchUp();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    void supabase.removeChannel(channel);
  };
}
