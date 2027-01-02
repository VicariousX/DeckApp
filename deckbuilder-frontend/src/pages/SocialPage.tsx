import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { getDisplayName } from "../auth/userDisplay";
import {
  acceptFriend,
  createGroup,
  createProposal,
  deleteProposal,
  ensureProfile,
  joinGroup,
  joinGroupChat,
  listConversations,
  listFriendships,
  listGroups,
  listMembers,
  listMessages,
  listProfiles,
  listProposals,
  listVotes,
  requestFriend,
  searchProfiles,
  sendMessage,
  setGroupPublic,
  setMemberRole,
  setProposalStatus,
  startDm,
  vote,
  type Conversation,
  type Friendship,
  type Member,
  type Message,
  type PlayGroup,
  type Profile,
  type Proposal,
  type Vote,
} from "../services/socialService";
import { watchMessages } from "../services/messageFeed";
import { HouseFormatEditor } from "../components/HouseFormatEditor";
import { CardSleevesPanel } from "../components/CardSleevesPanel";
import { blankHouseFormat, listGroupFormats, loadHouseFormats, saveGroupFormat, saveHouseFormats, saveRemoteHouseFormat } from "../services/houseFormatService";
import type { HouseFormat } from "../lib/formats/rules";
import styles from "./SocialPage.module.css";

type Tab = "friends" | "groups" | "messages" | "sleeves";
type GroupTab = "formats" | "rules" | "submissions" | "members";

function otherPerson(friendship: Friendship, me: string) {
  return friendship.requester_id === me ? friendship.addressee_id : friendship.requester_id;
}

/** Adds messages without repeating any, since the same one can arrive live and in a reload. */
function mergeMessages(known: Message[], rows: Message[]): Message[] {
  const byId = new Map([...known, ...rows].map((m) => [m.id, m]));
  return [...byId.values()].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
}

export function SocialPage() {
  const { user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "friends";
  const [error, setError] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [groups, setGroups] = useState<PlayGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [votes, setVotes] = useState<Vote[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeChat, setActiveChat] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [unread, setUnread] = useState<string[]>([]);
  const followThread = useRef(false);
  const sending = useRef(false);
  const [lookup, setLookup] = useState("");
  const [groupName, setGroupName] = useState("");
  const [proposalTitle, setProposalTitle] = useState("");
  const [proposalBody, setProposalBody] = useState("");
  const [draft, setDraft] = useState("");
  const [groupFormats, setGroupFormats] = useState<HouseFormat[]>([]);
  const [formatDraft, setFormatDraft] = useState<HouseFormat>(blankHouseFormat());
  const [showFinder, setShowFinder] = useState(false);
  const [groupTab, setGroupTab] = useState<GroupTab>("formats");
  const [formatSub, setFormatSub] = useState<"list" | "propose">("list");
  const [viewingFormat, setViewingFormat] = useState("");
  /** The group format just copied to the person's own. */
  const [imported, setImported] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [reviewId, setReviewId] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  async function learnNames(ids: string[]) {
    const people = await listProfiles([...new Set(ids)]);
    setNames((known) => ({ ...known, ...Object.fromEntries(people.map((p) => [p.id, p.display_name])) }));
  }

  async function refresh() {
    if (!user) return;
    await ensureProfile(user.id, getDisplayName(user));
    const [friendRows, groupRows, chats] = await Promise.all([
      listFriendships(user.id),
      listGroups(),
      listConversations(user.id),
    ]);
    setFriends(friendRows);
    void learnNames(friendRows.map((f) => otherPerson(f, user.id)));
    setGroups(groupRows);
    setConversations(chats);
    if (!selectedGroup && groupRows[0]) setSelectedGroup(groupRows[0].id);
    setActiveChat((current) => current || (chats[0]?.id ?? ""));
  }

  async function loadMessages(chatId: string) {
    const rows = await listMessages(chatId);
    showMessages(rows);
    void learnNames(rows.map((m) => m.sender_id));
  }

  function showMessages(rows: Message[]) {
    // Keep the newest message in view, unless the reader has scrolled up.
    const page = document.documentElement;
    followThread.current = page.scrollHeight - page.scrollTop - page.clientHeight < 80;
    setMessages((known) => mergeMessages(known, rows));
  }

  async function reloadChats() {
    if (!user) return;
    const chats = await listConversations(user.id);
    setConversations(chats);
    setActiveChat((current) => current || (chats[0]?.id ?? ""));
  }

  const onLiveMessage = useEffectEvent((message: Message) => {
    if (!conversations.some((c) => c.id === message.conversation_id)) void reloadChats();
    if (message.conversation_id === activeChat) {
      showMessages([message]);
      if (!names[message.sender_id]) void learnNames([message.sender_id]);
    } else if (message.sender_id !== user?.id) {
      setUnread((ids) => [...new Set([...ids, message.conversation_id])]);
    }
  });

  const onCatchUp = useEffectEvent(() => {
    void reloadChats();
    if (activeChat) void loadMessages(activeChat);
  });

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    return watchMessages({ onMessage: (message) => onLiveMessage(message), onCatchUp: () => onCatchUp() });
  }, [userId]);

  useLayoutEffect(() => {
    if (followThread.current && tab === "messages") window.scrollTo(0, document.documentElement.scrollHeight);
    followThread.current = false;
  }, [messages, tab]);

  useEffect(() => {
    void refresh();
  }, [user]);

  useEffect(() => {
    if (!selectedGroup) return;
    // Answers for a group that was left must not land on the next one.
    let left = false;
    setFormatDraft(blankHouseFormat());
    void listGroupFormats(selectedGroup).then((rows) => {
      if (!left) setGroupFormats(rows);
    });
    void Promise.all([listProposals(selectedGroup), listMembers(selectedGroup)]).then(async ([rows, memberRows]) => {
      if (left) return;
      setProposals(rows);
      setMembers(memberRows);
      setReviewId(rows.find((r) => (r.status ?? "open") === "open")?.id ?? "");
      const voteRows = await listVotes(rows.map((r) => r.id));
      if (left) return;
      setVotes(voteRows);
      await learnNames([...memberRows.map((m) => m.user_id), ...rows.map((r) => r.author_id)]);
    });
    return () => {
      left = true;
      setGroupFormats([]);
      setProposals([]);
      setMembers([]);
      setVotes([]);
    };
  }, [selectedGroup]);

  const shownGroup = useRef(selectedGroup);
  useEffect(() => {
    shownGroup.current = selectedGroup;
  }, [selectedGroup]);

  /** Runs one change to the open group, says what went wrong, then shows the group as saved. */
  async function changeGroup(change: (group: string) => PromiseLike<{ error?: { message: string } | null }>) {
    const group = selectedGroup;
    const { error: failed } = await change(group);
    setError(failed?.message ?? null);
    const [rows, memberRows, formatRows, groupRows] = await Promise.all([listProposals(group), listMembers(group), listGroupFormats(group), listGroups()]);
    const voteRows = await listVotes(rows.map((r) => r.id));
    setGroups(groupRows);
    if (shownGroup.current !== group) return !failed;
    setProposals(rows);
    setMembers(memberRows);
    setGroupFormats(formatRows);
    setVotes(voteRows);
    void learnNames([...memberRows.map((m) => m.user_id), ...rows.map((r) => r.author_id)]);
    return !failed;
  }

  /** The format is saved first, so a failure leaves the submission open to try again. */
  async function approve(proposal: Proposal) {
    await changeGroup(async (group) => {
      if (proposal.kind === "format" && user) {
        const saved = await saveGroupFormat(group, user.id, proposal.payload as unknown as HouseFormat);
        if (saved.error) return saved;
      }
      return setProposalStatus(proposal.id, "approved");
    });
  }

  useEffect(() => {
    if (!activeChat) return;
    let cancelled = false;
    void listMessages(activeChat).then((rows) => {
      if (cancelled) return;
      setMessages((known) => mergeMessages(known, rows));
      void learnNames(rows.map((m) => m.sender_id));
    });
    return () => {
      cancelled = true;
      setMessages([]);
      setUnread((ids) => ids.filter((id) => id !== activeChat));
    };
  }, [activeChat]);

  // The panels below need the account, which arrives a moment after a direct link opens.
  if (!user) return loading ? null : <Navigate to="/login" replace />;

  async function openChat(opening: ReturnType<typeof startDm>) {
    const chat = await opening;
    if (chat.error !== undefined) {
      setError(chat.error);
      return;
    }
    setError(null);
    setActiveChat(chat.id);
    setParams({ tab: "messages" });
    await refresh();
  }

  async function onLookup(e: FormEvent) {
    e.preventDefault();
    setProfiles(await searchProfiles(lookup.trim()));
  }

  async function onCreateGroup(e: FormEvent) {
    e.preventDefault();
    if (!user || !groupName.trim()) return;
    const created = await createGroup(user.id, groupName.trim(), "");
    setError(created.error ?? null);
    if (!created.id) return;
    setGroupName("");
    setSelectedGroup(created.id);
    void refresh();
  }

  async function onPropose(e: FormEvent) {
    e.preventDefault();
    if (!user || !selectedGroup || !proposalTitle.trim()) return;
    const sent = await changeGroup((group) => createProposal(group, user.id, proposalTitle.trim(), proposalBody.trim(), "rule"));
    if (!sent) return;
    setProposalTitle("");
    setProposalBody("");
  }

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!user || !activeChat || !draft.trim() || sending.current) return;
    sending.current = true;
    const sent = await sendMessage(activeChat, user.id, draft.trim());
    sending.current = false;
    if (sent.error) {
      setError(sent.error.message);
      return;
    }
    setError(null);
    // Keep anything typed while it was sent.
    setDraft((now) => (now === draft ? "" : now));
    await loadMessages(activeChat);
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1>Social</h1>
          <p>Friends, play groups, and messages.</p>
        </div>
        <div className={styles.tabs}>
          {(["friends", "groups", "messages", "sleeves"] as Tab[]).map((item) => (
            <button key={item} type="button" className={tab === item ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setParams({ tab: item })}>
              {item === "groups" ? "Play Group" : item === "sleeves" ? "Sleeves" : item[0].toUpperCase() + item.slice(1)}
            </button>
          ))}
        </div>
      </header>
      {error && <p className={styles.error}>{error}</p>}

      {tab === "sleeves" && <CardSleevesPanel />}

      {tab === "friends" && (
        <section className={styles.panel}>
          <form className={styles.row} onSubmit={onLookup}>
            <input value={lookup} onChange={(e) => setLookup(e.target.value)} placeholder="Look up a player" />
            <button type="submit" className="btn-main">Search</button>
          </form>
          {profiles.length === 0 && <p className={styles.muted}>Search for a player to add them.</p>}
          <ul>
            {profiles.map((p) => (
              <li key={p.id}>
                <span>{p.display_name}</span>
                <button type="button" className="btn-action" onClick={() => user && void requestFriend(user.id, p.id).then((res) => {
                  setError(res.error?.message ?? null);
                  void refresh();
                })}>Add friend</button>
                <button type="button" className="btn-action" onClick={() => void openChat(startDm(p.id))}>Message</button>
              </li>
            ))}
          </ul>
          <h2>Friends and requests</h2>
          {friends.length === 0 && <p className={styles.muted}>No friends or requests yet.</p>}
          <ul>
            {friends.map((f) => (
              <li key={f.id}>
                <span>
                  <strong>{names[otherPerson(f, user.id)] || "Player"}</strong>
                  <span className={styles.muted}>
                    {f.status === "accepted" ? "Friend" : f.addressee_id === user.id ? "Wants to be your friend" : "Request sent"}
                  </span>
                </span>
                {f.status === "pending" && f.addressee_id === user?.id && (
                  <button type="button" className="btn-main" onClick={() => void acceptFriend(f.id).then((res) => {
                    setError(res.error?.message ?? null);
                    return refresh();
                  })}>Accept</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === "groups" && (
        <section className={styles.workspace}>
          <aside className={styles.groupRail}>
            <button type="button" className={`btn-choice ${styles.tab}`} onClick={() => setShowFinder((v) => !v)}>
              {showFinder ? "Hide finder" : "Find or create"}
            </button>
            {groups.map((g) => (
              <button key={g.id} type="button" className={selectedGroup === g.id ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setSelectedGroup(g.id)}>
                {g.name}
              </button>
            ))}
            {showFinder && (
              <form className={styles.stack} onSubmit={onCreateGroup}>
                <input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="New play group" />
                <button type="submit" className="btn-main">Create</button>
              </form>
            )}
          </aside>
          <div className={styles.groupMain}>
            {!selectedGroup && <p>Create or pick a play group.</p>}
            {selectedGroup && (() => {
              const group = groups.find((g) => g.id === selectedGroup);
              const mine = members.find((m) => m.user_id === user?.id);
              const isStaff = mine?.role === "owner" || mine?.role === "admin" || group?.owner_id === user?.id;
              const inGroup = isStaff || mine?.role === "member";
              const formats = groupFormats;
              const open = proposals.filter((p) => (p.status ?? "open") === "open");
              const review = open.find((p) => p.id === reviewId) ?? open[0];
              const tally = (id: string) => votes.filter((v) => v.proposal_id === id);
              return (
                <>
                  <div className={styles.groupHead}>
                    <div>
                      <h2>{group?.name}</h2>
                      <p>{group?.is_public === false ? "Private group" : "Public group"}</p>
                    </div>
                    <div className={styles.row}>
                      {!mine && (
                        <button type="button" className="btn-action" onClick={() => void changeGroup((id) => joinGroup(user.id, id, group?.is_public === false))}>
                          {group?.is_public === false ? "Request to join" : "Join group"}
                        </button>
                      )}
                      {mine?.role === "pending" && <span className={styles.muted}>Request sent</span>}
                      <button type="button" className="btn-action" onClick={() => void openChat(joinGroupChat(selectedGroup))}>Join Group Chat</button>
                    </div>
                  </div>
                  <div className={styles.tabs}>
                    {(["formats", "rules", "submissions", "members"] as GroupTab[]).map((item) => (
                      <button key={item} type="button" className={groupTab === item ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setGroupTab(item)}>
                        {item === "formats" ? "Group Formats" : item === "rules" ? "Group Rules" : item === "submissions" ? "Submissions" : "Members"}
                      </button>
                    ))}
                  </div>
                  {!inGroup && <p className={styles.muted}>{mine ? "You can propose and vote once your request is approved." : "Join this group to propose and vote."}</p>}
                  {groupTab === "formats" && (
                    <>
                      <div className={styles.tabs}>
                        <button type="button" className={formatSub === "list" ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setFormatSub("list")}>Approved formats</button>
                        {inGroup && <button type="button" className={formatSub === "propose" ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setFormatSub("propose")}>Propose format</button>}
                      </div>
                      {(formatSub === "list" || !inGroup) && (
                        formats.length === 0
                          ? <p className={styles.muted}>No approved formats yet. Propose one for the group to vote on.</p>
                          : <>
                              <ul>
                                {formats.map((f) => (
                                  <li key={f.id}>
                                    <div>
                                      <strong>{f.name}</strong>
                                      <span className={styles.muted}>{f.basedOn || "custom"} · {f.deckSize || "any"} cards · banned {(f.banned ?? []).length} · restricted {(f.restricted ?? []).length}</span>
                                    </div>
                                    <div className={styles.row}>
                                      <button type="button" className={`btn-action ${styles.tab}`} onClick={() => setViewingFormat(viewingFormat === f.id ? "" : f.id)}>View rules</button>
                                      <button type="button" className={`btn-action ${styles.tab}`} onClick={() => {
                                        if (!user) return;
                                        const copy = { ...f, id: crypto.randomUUID(), isPublic: false };
                                        const mine = loadHouseFormats();
                                        saveHouseFormats([...mine.filter((row) => row.name !== copy.name), copy]);
                                        void saveRemoteHouseFormat(user.id, copy).then((res) => {
                                          setError(res.error?.message ?? null);
                                          if (!res.error) setImported(f.id);
                                        });
                                      }}>{imported === f.id ? "Imported" : "Import"}</button>
                                      {inGroup && <button type="button" className={`btn-action ${styles.tab}`} onClick={() => { setFormatDraft(f); setFormatSub("propose"); }}>Propose change</button>}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                              {formats.filter((f) => f.id === viewingFormat).map((f) => (
                                <dl key={f.id} className={styles.breakdown}>
                                  <div><dt>Based on</dt><dd>{f.basedOn || "custom"}</dd></div>
                                  <div><dt>Deck size</dt><dd>{f.deckSize ?? "any"}</dd></div>
                                  <div><dt>Sideboard</dt><dd>{f.sideboardSize ?? "any"}</dd></div>
                                  <div><dt>Copy limit</dt><dd>{f.copyLimit}</dd></div>
                                  <div><dt>Singleton</dt><dd>{f.singleton ? "Yes" : "No"}</dd></div>
                                  <div><dt>Commander</dt><dd>{f.commanderRequired ? "Required" : "Optional"}</dd></div>
                                  <div><dt>Color identity</dt><dd>{f.colorIdentity ? "Enforced" : "Off"}</dd></div>
                                  <div><dt>Whitelist</dt><dd>{(f.whitelist ?? []).join(", ") || "None"}</dd></div>
                                  <div><dt>Banned</dt><dd>{(f.banned ?? []).join(", ") || "None"}</dd></div>
                                  <div><dt>Restricted</dt><dd>{(f.restricted ?? []).join(", ") || "None"}</dd></div>
                                  <div><dt>Rules</dt><dd>{(f.rules ?? []).map((r) => `${r.kind}${r.target ? ` ${r.target}` : ""} ${r.value}`).join(", ") || "None"}</dd></div>
                                  {f.notes && <div><dt>Notes</dt><dd>{f.notes}</dd></div>}
                                </dl>
                              ))}
                            </>
                      )}
                      {formatSub === "propose" && inGroup && (
                        <>
                          <div className={styles.tabs}>
                            <button type="button" className={`btn-action ${styles.tab}`} onClick={() => setFormatDraft(blankHouseFormat())}>New format</button>
                            {formats.map((f) => (
                              <button key={f.id} type="button" className={`btn-choice ${styles.tab}`} onClick={() => setFormatDraft(f)}>{f.name}</button>
                            ))}
                          </div>
                          <HouseFormatEditor
                            draft={formatDraft}
                            setDraft={setFormatDraft}
                            saveLabel="Propose this change"
                            onSave={() => {
                              if (!user) return;
                              void saveRemoteHouseFormat(user.id, formatDraft);
                              void changeGroup((group) => createProposal(group, user.id, formatDraft.name, formatDraft.notes || "Format change", "format", formatDraft as unknown as Record<string, unknown>));
                            }}
                          />
                        </>
                      )}
                    </>
                  )}
                  {groupTab === "rules" && inGroup && (
                    <form className={styles.stack} onSubmit={onPropose}>
                      <input value={proposalTitle} onChange={(e) => setProposalTitle(e.target.value)} placeholder="Group rule" />
                      <textarea value={proposalBody} onChange={(e) => setProposalBody(e.target.value)} placeholder="What should the group vote on?" />
                      <button type="submit" className="btn-main">Propose group rule</button>
                    </form>
                  )}
                  {groupTab === "submissions" && (
                    <div className={styles.review}>
                      <aside>
                        {open.map((p) => (
                          <button key={p.id} type="button" className={review?.id === p.id ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setReviewId(p.id)}>
                            {p.title}
                          </button>
                        ))}
                        {open.length === 0 && <p className={styles.muted}>No open submissions.</p>}
                      </aside>
                      {review && (
                        <article>
                          <div className={styles.reviewHead}>
                            <div>
                              <h3>{review.title}</h3>
                              <p className={styles.muted}>{review.kind === "format" ? "Format proposal" : "Group rule"} · {names[review.author_id] || "Player"}</p>
                            </div>
                            {isStaff && (
                              <div className={styles.menuWrap}>
                                <button type="button" className={styles.menuBtn} aria-label="Submission options" onClick={() => setMenuOpen((v) => !v)}>⋯</button>
                                {menuOpen && (
                                  <div className={styles.menu}>
                                    <button className="btn-action" type="button" onClick={() => {
                                      setMenuOpen(false);
                                      void approve(review);
                                    }}>Approve</button>
                                    <button className="btn-action is-danger" type="button" onClick={() => { setMenuOpen(false); void changeGroup(() => deleteProposal(review.id)); }}>Remove</button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          <p>{review.body}</p>
                          {review.kind === "format" && (
                            <dl className={styles.breakdown}>
                              <div><dt>Based on</dt><dd>{(review.payload as { basedOn?: string })?.basedOn || "custom"}</dd></div>
                              <div><dt>Deck size</dt><dd>{String((review.payload as { deckSize?: number | null })?.deckSize ?? "any")}</dd></div>
                              <div><dt>Copy limit</dt><dd>{String((review.payload as { copyLimit?: number })?.copyLimit ?? "—")}</dd></div>
                              <div><dt>Singleton</dt><dd>{(review.payload as { singleton?: boolean })?.singleton ? "Yes" : "No"}</dd></div>
                              <div><dt>Commander</dt><dd>{(review.payload as { commanderRequired?: boolean })?.commanderRequired ? "Required" : "Optional"}</dd></div>
                              <div><dt>Color identity</dt><dd>{(review.payload as { colorIdentity?: boolean })?.colorIdentity ? "Enforced" : "Off"}</dd></div>
                              <div><dt>Whitelist</dt><dd>{((review.payload as { whitelist?: string[] })?.whitelist ?? []).join(", ") || "None"}</dd></div>
                              <div><dt>Blacklist</dt><dd>{((review.payload as { banned?: string[] })?.banned ?? []).join(", ") || "None"}</dd></div>
                              <div><dt>Rules</dt><dd>{((review.payload as { rules?: { kind: string; value: number; target?: string }[] })?.rules ?? []).map((r) => `${r.kind}${r.target ? ` ${r.target}` : ""} ${r.value}`).join(", ") || "None"}</dd></div>
                            </dl>
                          )}
                          <p className={styles.muted}>{tally(review.id).filter((v) => v.vote === "yes").length} yes / {tally(review.id).filter((v) => v.vote === "no").length} no</p>
                          {inGroup && <div className={styles.row}>
                            <button type="button" className={`btn-choice${tally(review.id).some((v) => v.user_id === user?.id && v.vote === "yes") ? ` ${styles.voteOn}` : ""}`} onClick={() => void changeGroup(() => vote(review.id, user.id, "yes"))}>Vote yes</button>
                            <button type="button" className={`btn-choice${tally(review.id).some((v) => v.user_id === user?.id && v.vote === "no") ? ` ${styles.voteOn}` : ""}`} onClick={() => void changeGroup(() => vote(review.id, user.id, "no"))}>Vote no</button>
                          </div>}
                        </article>
                      )}
                    </div>
                  )}
                  {groupTab === "members" && (
                    <>
                      {isStaff && (
                        <button type="button" className="btn-action" onClick={() => void changeGroup((id) => setGroupPublic(id, group?.is_public === false))}>
                          Make {group?.is_public === false ? "public" : "private"}
                        </button>
                      )}
                      <ul>
                        {members.map((m) => (
                          <li key={m.user_id}>
                            <span>{names[m.user_id] || "Player"}</span>
                            <span className={styles.muted}>{m.role}</span>
                            {isStaff && m.role === "pending" && (
                              <button type="button" className="btn-main" onClick={() => void changeGroup((id) => setMemberRole(id, m.user_id, "member"))}>Approve</button>
                            )}
                            {isStaff && m.role === "member" && (
                              <button type="button" className="btn-action" onClick={() => void changeGroup((id) => setMemberRole(id, m.user_id, "admin"))}>Make admin</button>
                            )}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </>
              );
            })()}
          </div>
        </section>
      )}

      {tab === "messages" && (
        <section className={styles.messages}>
          <aside>
            {conversations.map((c) => (
              <button key={c.id} type="button" className={activeChat === c.id ? styles.tabOn : `btn-choice ${styles.tab}`} onClick={() => setActiveChat(c.id)}>
                {c.title || (c.kind === "group" ? "Group chat" : "Direct message")}
                {unread.includes(c.id) && c.id !== activeChat && <span className={styles.unread}>New</span>}
              </button>
            ))}
            {conversations.length === 0 && <p className={styles.muted}>No chats yet. Message a friend or join a play group chat.</p>}
          </aside>
          <div>
            <ul className={styles.thread}>
              {messages.filter((m) => m.conversation_id === activeChat).map((m) => (
                <li key={m.id} className={m.sender_id === user.id ? styles.mine : ""}>
                  <span>
                    <strong className={styles.sender}>{m.sender_id === user.id ? "You" : names[m.sender_id] || "Player"}</strong>
                    {m.body}
                  </span>
                </li>
              ))}
            </ul>
            <form className={styles.row} onSubmit={onSend}>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write a message" />
              <button type="submit" className="btn-main">Send</button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
