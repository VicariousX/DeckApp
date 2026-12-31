import type { Deck, DeckCard, DeckDetail, DeckTag } from "../types/deck";
import {
  addTag,
  applyWrite,
  changeBetween,
  changesList,
  dropWrite,
  mergeState,
  newTag,
  planWrites,
  removeTag,
  renameChange,
  renameTag,
  repeatChange,
  revertChange,
  type CardChange,
  type DeckState,
  type DeckWrite,
} from "../lib/deck/deckState";
import {
  noteDeckEdit,
  peekDeckDetail,
  readDeckDetail,
  registerDeckSaves,
  rememberDeckDetail,
} from "./deckService";
import { sendDeckWrite, type WriteResult } from "./deckWrites";
import { applyDrawerNameTags, ensureProfileTags } from "./profileTags";

/**
 * One open deck: what the screen shows, what the server has, and the single
 * queue between them.
 *
 * An edit changes `view` at once. The queue then compares `view` with `saved`
 * and sends the difference, one step at a time. Refreshes take their turn in the
 * same queue and unsaved edits are carried over to the fresh copy, so nothing
 * can overtake or overwrite anything else. Undo is just another edit.
 */

export type DeckBackend = {
  load: (deckId: string, userId: string | null) => Promise<{ detail: DeckDetail | null; error: string | null }>;
  send: (deckId: string, write: DeckWrite) => Promise<WriteResult>;
  /** Called once after a batch that changed which cards are in the deck. */
  listChanged: (deckId: string) => Promise<void>;
};

/** Something outside the cards that an edit changed too, such as which list a card is in. */
export type Beside = { undo: () => void; redo: () => void };
type Step = CardChange & { beside?: Beside };

export type DeckSnapshotState = {
  detail: DeckDetail | null;
  loading: boolean;
  problem: string | null;
  /** There is no such deck, or this player may not read it. The server does not say which. */
  missing: boolean;
  canUndo: boolean;
  canRedo: boolean;
};

const UNDO_LIMIT = 50;
const PARALLEL = 8;
const LOAD_TIMEOUT_MS = 45_000;
const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const NOT_FOUND = "Deck not found.";
const OFFLINE = "Your latest changes are not saved yet. DeckApp will keep trying, so leave this page open.";

const supabaseBackend: DeckBackend = {
  async load(deckId, userId) {
    const { detail, error } = await readDeckDetail(deckId, { retry: false });
    if (detail && userId && detail.deck.user_id === userId) {
      const synced = await ensureProfileTags(deckId, userId);
      if (synced) detail.tags = synced;
      const tagged = await applyDrawerNameTags(userId, detail.cards, detail.tags);
      if (tagged) {
        detail.cards = detail.cards.map((card) =>
          tagged.has(card.id) ? { ...card, tag_ids: tagged.get(card.id) } : card
        );
      }
    }
    return { detail, error };
  },
  send: sendDeckWrite,
  listChanged: noteDeckEdit,
};

function describe(write: DeckWrite) {
  switch (write.kind) {
    case "insertCards":
      return write.cards.length === 1 ? `add ${write.cards[0].name}` : `add ${write.cards.length} cards`;
    case "deleteCards":
      return write.ids.length === 1 ? "remove that card" : `remove ${write.ids.length} cards`;
    case "updateCard":
      return "change that card";
    case "insertTags":
      return write.tags.length === 1 ? `create the tag “${write.tags[0].name}”` : "create those tags";
    case "renameTag":
      return `rename that tag to “${write.name}”`;
    case "deleteTags":
      return "delete that tag";
    default:
      return "change the tags on that card";
  }
}

export class DeckSession {
  readonly deckId: string;
  private backend: DeckBackend;
  private userId: string | null = null;

  private deck: Deck | null = null;
  private view: DeckState = { cards: [], tags: [] };
  private saved: DeckState = { cards: [], tags: [] };
  /** What we were sending when a write failed. The server may have any part of it until the next load says. */
  private attempted: DeckState | null = null;

  private undoSteps: Step[] = [];
  private redoSteps: Step[] = [];

  /** Goes up when another player signs in, so answers meant for the last one are dropped. */
  private epoch = 0;
  private wantsLoad = false;
  private jobs: (() => Promise<void>)[] = [];
  private running = false;
  /** The deck is gone or not ours to read, so nothing is sent until it can be read again. */
  private blocked = false;
  private listDirty = false;
  private conflicts = 0;
  private failures = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;

  private loading: boolean;
  private problem: { kind: "offline" | "load" | "other"; text: string } | null = null;
  private listeners = new Set<() => void>();
  private waiters: (() => void)[] = [];
  private snapshot: DeckSnapshotState;

  constructor(deckId: string, cached: DeckDetail | null, backend: DeckBackend = supabaseBackend) {
    this.deckId = deckId;
    this.backend = backend;
    this.loading = !cached;
    if (cached) {
      this.deck = cached.deck;
      this.view = this.saved = { cards: cached.cards, tags: cached.tags };
    }
    this.snapshot = this.takeSnapshot();
  }

  // --- what the page reads ---

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  get cards() {
    return this.view.cards;
  }

  get watched() {
    return this.listeners.size > 0;
  }

  /** True while the screen shows something the server does not have, or may not have after a failed write. */
  get unsaved() {
    return (
      !this.blocked &&
      (this.jobs.length > 0 || this.attempted !== null || planWrites(this.saved, this.view).length > 0)
    );
  }

  dismissProblem() {
    this.problem = null;
    this.publish();
  }

  // --- loading ---

  /** Show the deck to this player and fetch a fresh copy. */
  open(userId: string | null) {
    if (this.userId && this.userId !== userId) this.reset();
    this.userId = userId;
    this.refresh();
  }

  refresh() {
    this.wantsLoad = true;
    this.blocked = false;
    if (!this.deck) {
      this.loading = true;
      if (this.problem?.kind === "load") this.problem = null;
      this.publish();
    }
    this.wake();
  }

  private reset() {
    this.epoch += 1;
    this.clear();
    this.loading = true;
    this.publish();
  }

  private clear() {
    this.deck = null;
    this.view = this.saved = { cards: [], tags: [] };
    this.attempted = null;
    this.undoSteps = [];
    this.redoSteps = [];
    this.listDirty = false;
  }

  // --- edits ---

  /** Change the cards on screen and queue the save. Every call is one undo step. */
  edit(change: (cards: DeckCard[]) => DeckCard[], beside?: Beside) {
    if (!this.deck) return false;
    const next = change(this.view.cards);
    const step = changeBetween(this.view.cards, next) ?? (beside && { before: [], after: [] });
    if (!step) return false;
    this.undoSteps.push({ ...step, beside });
    if (this.undoSteps.length > UNDO_LIMIT) this.undoSteps.shift();
    this.redoSteps = [];
    this.show({ ...this.view, cards: next }, changesList(step));
    return true;
  }

  undo() {
    const step = this.undoSteps.pop();
    if (!step) return;
    this.redoSteps.push(step);
    step.beside?.undo();
    this.show(revertChange(this.view, step), changesList(step));
  }

  redo() {
    const step = this.redoSteps.pop();
    if (!step) return;
    this.undoSteps.push(step);
    step.beside?.redo();
    this.show(repeatChange(this.view, step), changesList(step));
  }

  createTag(name: string): DeckTag | null {
    const wanted = name.trim();
    if (!wanted || !this.deck || !this.nameIsFree(wanted)) return null;
    const tag = newTag(this.deckId, wanted);
    this.show(addTag(this.view, tag));
    return tag;
  }

  renameTag(id: string, name: string) {
    const wanted = name.trim();
    const tag = this.view.tags.find((item) => item.id === id);
    if (!wanted || !tag || tag.name === wanted || !this.nameIsFree(wanted)) return;
    this.show(renameTag(this.view, id, wanted));
  }

  deleteTag(id: string) {
    this.show(removeTag(this.view, id));
  }

  private nameIsFree(name: string) {
    if (!this.view.tags.some((tag) => tag.name === name)) return true;
    this.report(`This deck already has a tag called “${name}”.`);
    return false;
  }

  /** Show a change to the deck itself, such as its name, that has already been saved. */
  patchDeck(patch: Partial<Deck>) {
    if (!this.deck) return;
    this.deck = { ...this.deck, ...patch };
    this.publish();
  }

  /** Run something after the edits made so far have been saved, and before any later ones. */
  afterSaving<T>(job: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.jobs.push(() => job().then(resolve, reject));
      this.wake();
    });
  }

  /** Resolves when everything is saved, or when saving is stuck and has to be retried later. */
  settled(): Promise<void> {
    if (!this.running) return Promise.resolve();
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  // --- the queue ---

  /** Try again now instead of waiting for the next retry. */
  retryNow() {
    if (!this.retryTimer) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.wake();
  }

  private show(next: DeckState, listChanged = false) {
    this.view = next;
    if (listChanged) {
      this.listDirty = true;
      if (this.deck?.completed_at) this.deck = { ...this.deck, completed_at: null };
    }
    this.publish();
    this.wake();
  }

  private wake() {
    if (this.running || this.retryTimer) return;
    this.running = true;
    void this.run();
  }

  private async run() {
    try {
      while (await this.step());
    } catch (error) {
      this.retryLater(error instanceof Error ? error.message : String(error));
    }
    this.running = false;
    for (const done of this.waiters.splice(0)) done();
  }

  /** Do the next thing in line. False when there is nothing left or it has to wait. */
  private async step(): Promise<boolean> {
    if (this.wantsLoad) return this.load();
    if (this.blocked || !this.deck) return false;
    const groups = planWrites(this.saved, this.view);
    if (groups.length) return this.send(groups[0]);
    if (this.listDirty) {
      this.listDirty = false;
      await this.backend.listChanged(this.deckId);
      return true;
    }
    const job = this.jobs.shift();
    if (job) {
      await job();
      return true;
    }
    if (this.problem?.kind === "offline") this.dismissProblem();
    this.failures = 0;
    return false;
  }

  private async load(): Promise<boolean> {
    this.wantsLoad = false;
    const epoch = this.epoch;
    const { detail, error } = await withTimeout(this.backend.load(this.deckId, this.userId)).catch((reason) => ({
      detail: null,
      error: reason instanceof Error ? reason.message : String(reason),
    }));
    if (epoch !== this.epoch) return true;
    this.loading = false;
    if (!detail) {
      this.blocked = error === NOT_FOUND;
      // Someone else's deck that can no longer be read must not stay on screen.
      if (this.blocked && this.deck?.user_id !== this.userId) this.clear();
      this.wantsLoad = !this.blocked;
      if (this.unsaved) return this.retryLater(error ?? "");
      this.report(error ?? "Could not load this deck.", "load");
      return false;
    }
    const merged = mergeState(this.saved, this.view, detail, this.attempted);
    this.saved = { cards: detail.cards, tags: detail.tags };
    this.view = { cards: merged.cards, tags: merged.tags };
    this.attempted = null;
    if (this.problem?.kind === "load") this.problem = null;
    this.deck = this.listDirty ? { ...detail.deck, completed_at: null } : detail.deck;
    if (merged.cardAliases.size || merged.tagAliases.size) {
      const follow = (step: Step) => ({ ...step, ...renameChange(step, merged.cardAliases, merged.tagAliases) });
      this.undoSteps = this.undoSteps.map(follow);
      this.redoSteps = this.redoSteps.map(follow);
    }
    this.publish();
    return true;
  }

  private async send(group: DeckWrite[]): Promise<boolean> {
    const epoch = this.epoch;
    const target = this.view;
    const results: WriteResult[] = [];
    for (let i = 0; i < group.length; i += PARALLEL) {
      const batch = group.slice(i, i + PARALLEL);
      const done = await Promise.all(batch.map((write) => this.backend.send(this.deckId, write)));
      if (epoch !== this.epoch) return true;
      batch.forEach((write, at) => {
        if (done[at].status === "saved") this.saved = applyWrite(this.saved, write);
      });
      results.push(...done);
      if (done.some((result) => result.status !== "saved")) break;
    }

    if (results.every((result) => result.status === "saved")) {
      this.failures = 0;
      this.conflicts = 0;
      return true;
    }

    // Any part of this may have landed, so read the deck again before sending more.
    this.attempted = target;
    this.wantsLoad = true;
    for (const result of results) {
      if (result.status === "retry") return this.retryLater(result.message);
    }
    this.failures = 0;
    if (results.some((result) => result.status === "conflict") && this.conflicts < 2) {
      this.conflicts += 1;
      return true;
    }
    this.conflicts = 0;
    results.forEach((result, at) => {
      if (result.status === "saved") return;
      this.view = dropWrite(this.view, this.saved, group[at]);
      this.report(`Could not ${describe(group[at])}: ${result.message}`);
    });
    return true;
  }

  private retryLater(message: string): false {
    const wait = RETRY_MS[Math.min(this.failures, RETRY_MS.length - 1)];
    this.failures += 1;
    console.warn("[deck] save failed, will retry:", message);
    if (this.failures > 1 && !this.problem) {
      this.problem = { kind: "offline", text: OFFLINE };
      this.publish();
    }
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.wake();
    }, wait);
    return false;
  }

  private report(text: string, kind: "load" | "other" = "other") {
    this.problem = { kind, text };
    this.publish();
  }

  private takeSnapshot(): DeckSnapshotState {
    return {
      detail: this.deck ? { deck: this.deck, ...this.view } : null,
      loading: this.loading,
      problem: this.problem?.text ?? null,
      missing: this.blocked && !this.deck,
      canUndo: this.undoSteps.length > 0,
      canRedo: this.redoSteps.length > 0,
    };
  }

  private publish() {
    this.snapshot = this.takeSnapshot();
    if (this.snapshot.detail) rememberDeckDetail(this.snapshot.detail);
    for (const listener of this.listeners) listener();
  }
}

function withTimeout<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The server took too long to answer.")), LOAD_TIMEOUT_MS);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

const sessions = new Map<string, DeckSession>();

/** The one session for a deck. It outlives the page, so leaving does not drop unsaved edits. */
export function deckSession(deckId: string): DeckSession {
  const open = sessions.get(deckId);
  if (open) return open;
  const session = new DeckSession(deckId, peekDeckDetail(deckId));
  sessions.set(deckId, session);
  return session;
}

registerDeckSaves({
  settled: async (deckId) => sessions.get(deckId)?.settled(),
  changedElsewhere: (deckId) => {
    const session = sessions.get(deckId);
    if (session?.watched) session.refresh();
  },
  forget: (deckId) => {
    sessions.delete(deckId);
  },
  onScreen: (deckId) => sessions.get(deckId)?.watched ?? false,
});

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    for (const session of sessions.values()) session.retryNow();
  });
  window.addEventListener("beforeunload", (event) => {
    if ([...sessions.values()].some((session) => session.unsaved)) event.preventDefault();
  });
}
