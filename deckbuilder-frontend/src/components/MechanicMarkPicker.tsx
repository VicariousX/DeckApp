import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../auth/AuthProvider";
import {
  AGENCY_LABEL,
  mechanicById,
  type Agency,
  type MechanicFamily,
} from "../lib/mechanics/catalog";
import { isProxyAdmin } from "../lib/proxyAdmin";
import {
  isCurrentUserAdmin,
  listMarksForOracle,
  lockMark,
  proposeMark,
  updateMark,
  voteMark,
  type MarkStatus,
  type MechanicMark,
} from "../services/mechanicMarkService";
import { oracleLines, quoteForMechanic } from "../lib/mechanics/oracleQuote";
import { renderTextWithSymbols } from "../utils/symbols";
import { useCatalog } from "../hooks/useCatalog";
import { MarkEditor } from "./marks/MarkEditor";
import { MarkFields } from "./MarkFields";
import styles from "./MechanicMarkPicker.module.css";

type Props = { oracleId: string; oracleText?: string };

const STATUS_LABEL: Record<MarkStatus, string> = {
  proposed: "Proposed",
  accepted: "Accepted",
  locked: "Locked",
  flagged: "Flagged",
  rejected: "Rejected",
};

function MarkMenu({
  mark,
  admin,
  canEdit,
  canVote,
  busy,
  onVote,
  onLock,
  onEdit,
}: {
  mark: MechanicMark;
  admin: boolean;
  canEdit: boolean;
  canVote: boolean;
  busy: boolean;
  onVote: (kind: "endorse" | "flag") => void;
  onLock: () => void;
  onEdit: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function place() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = 168;
    setBox({
      top: rect.bottom + 4,
      left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
    });
  }

  useEffect(() => {
    if (!open) return;
    function onDoc(e: PointerEvent) {
      const target = e.target as Node;
      if (button.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.more}
        aria-label="Mark actions"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={(e) => {
          e.stopPropagation();
          if (open) {
            setOpen(false);
            return;
          }
          place();
          setOpen(true);
        }}
      >
        <span aria-hidden="true">⋮</span>
      </button>
      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              className={styles.moreMenu}
              role="menu"
              style={{ top: box.top, left: box.left }}
            >
              <p className={styles.moreStatus} data-status={mark.status}>
                {STATUS_LABEL[mark.status]}
              </p>
              {canVote ? (
                <>
                  <button className="btn-menu" type="button" role="menuitem" disabled={busy} onClick={() => { setOpen(false); onVote("endorse"); }}>
                    Endorse {mark.endorse_count}
                  </button>
                  <button className="btn-menu" type="button" role="menuitem" disabled={busy} onClick={() => { setOpen(false); onVote("flag"); }}>
                    Flag {mark.flag_count}
                  </button>
                </>
              ) : null}
              {canEdit ? (
                <button className="btn-menu" type="button" role="menuitem" onClick={() => { setOpen(false); onEdit(); }}>
                  Edit
                </button>
              ) : null}
              {admin ? (
                <button className="btn-menu" type="button" role="menuitem" onClick={() => { setOpen(false); onLock(); }}>
                  {mark.status === "locked" ? "Unlock" : "Lock"}
                </button>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function MechanicMarkPicker({ oracleId, oracleText = "" }: Props) {
  const { user } = useAuth();
  useCatalog();
  const [making, setMaking] = useState(false);
  const [marks, setMarks] = useState<MechanicMark[]>([]);
  const [admin, setAdmin] = useState(false);
  const [family, setFamily] = useState<MechanicFamily | "">("");
  const [mechanicId, setMechanicId] = useState("");
  const [relation, setRelation] = useState<Agency>("cause");
  const [editing, setEditing] = useState<MechanicMark | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [voting, setVoting] = useState<string | null>(null);
  const [focusLine, setFocusLine] = useState<number | null>(null);
  const lineRefs = useRef<Array<HTMLElement | null>>([]);

  async function reload() {
    const { marks: list, error } = await listMarksForOracle(oracleId);
    if (error) setStatus(error);
    else setMarks(list);
    return list;
  }

  useEffect(() => {
    void reload();
  }, [oracleId]);

  useEffect(() => {
    if (!user) return;
    void isCurrentUserAdmin(user.id).then(setAdmin);
  }, [user]);

  const selected = mechanicId ? mechanicById(mechanicId) : undefined;
  const lines = useMemo(() => oracleLines(oracleText), [oracleText]);
  const quotes = useMemo(() => {
    const map = new Map<string, { text: string; index: number } | null>();
    for (const mark of marks) {
      const def = mechanicById(mark.mechanic_id);
      map.set(
        mark.id,
        def ? quoteForMechanic(oracleText, def) : null
      );
    }
    return map;
  }, [marks, oracleText]);

  useEffect(() => {
    if (focusLine == null) return;
    lineRefs.current[focusLine]?.scrollIntoView({ block: "nearest" });
  }, [focusLine]);

  const canEdit = isProxyAdmin(user);

  function beginEdit(mark: MechanicMark) {
    const def = mechanicById(mark.mechanic_id);
    setEditing(mark);
    setFamily(def?.family ?? "");
    setMechanicId(mark.mechanic_id);
    setRelation(mark.relation);
    setStatus(null);
  }

  function cancelEdit() {
    setEditing(null);
    setFamily("");
    setMechanicId("");
    setRelation("cause");
  }

  async function submit() {
    if (!user || !selected) {
      setStatus("Sign in to mark cards.");
      return;
    }
    setBusy(true);
    if (editing) {
      const { error } = await updateMark(editing.id, {
        mechanic_id: selected.id,
        relation,
      });
      setBusy(false);
      setStatus(error ?? `Updated ${selected.name}.`);
      if (!error) {
        cancelEdit();
        void reload();
      }
      return;
    }
    const { error } = await proposeMark(user.id, {
      oracle_id: oracleId,
      mechanic_id: selected.id,
      relation,
    });
    setBusy(false);
    setStatus(error ?? `Proposed ${selected.name}. It waits for a vote under Search, Marks, Suggestions.`);
    if (!error) void reload();
  }

  async function vote(mark: MechanicMark, kind: "endorse" | "flag") {
    if (!user || voting) return;
    setVoting(mark.id);
    const { error } = await voteMark(user.id, mark.id, kind);
    setVoting(null);
    if (error) {
      setStatus(error);
      return;
    }
    const name = mechanicById(mark.mechanic_id)?.name ?? mark.mechanic_id;
    const now = (await reload()).find((item) => item.id === mark.id);
    if (kind === "endorse") setStatus(`Endorsed ${name}.`);
    else if (!now) setStatus(`${name} is off this card.`);
    else if (now.status === "locked") setStatus(`Flagged ${name}. The owner locked it, so it stays until they change it.`);
    else setStatus(`Flagged ${name}. It waits for a vote under Search, Marks, Suggestions.`);
  }

  return (
    <div className={styles.wrap}>
      {lines.length > 0 ? (
        <div className={styles.oracle}>
          {lines.map((line, i) =>
            line.kind === "face" ? (
              <p key={`face-${i}`} className={styles.faceLabel}>
                {line.text}
              </p>
            ) : (
              <p
                key={line.index}
                ref={(node) => {
                  lineRefs.current[line.index] = node;
                  for (const rem of line.reminders) lineRefs.current[rem.index] = node;
                }}
                className={
                  line.index === focusLine || line.reminders.some((rem) => rem.index === focusLine)
                    ? styles.oracleHit
                    : styles.oracleLine
                }
              >
                {renderTextWithSymbols(line.source, 15)}
              </p>
            )
          )}
        </div>
      ) : null}

      <section className={styles.marks}>
        <div className={styles.sectionHead}>
          <h3>On this card</h3>
          <span>{marks.length}</span>
        </div>
        {marks.length === 0 ? (
          <p className={styles.empty}>No marks yet. Propose how this card uses a mechanic.</p>
        ) : (
          <ul className={styles.markList}>
            {marks.map((m) => {
              const def = mechanicById(m.mechanic_id);
              const quote = quotes.get(m.id) ?? null;
              return (
                <li
                  key={m.id}
                  className={quote?.index === focusLine && focusLine != null ? styles.markOn : styles.mark}
                  onMouseEnter={() => setFocusLine(quote?.index ?? null)}
                  onMouseLeave={() => setFocusLine(null)}
                  onFocus={() => setFocusLine(quote?.index ?? null)}
                  onBlur={() => setFocusLine(null)}
                >
                  <strong>{def?.name ?? m.mechanic_id}</strong>
                  {def?.hint ? (
                    <span className={styles.def} title={def.hint}>
                      {def.hint}
                    </span>
                  ) : (
                    <span className={styles.def} />
                  )}
                  <span className={styles.role}>{AGENCY_LABEL[m.relation]}</span>
                  <MarkMenu
                    mark={m}
                    admin={admin}
                    canEdit={canEdit}
                    canVote={Boolean(user)}
                    busy={voting === m.id}
                    onVote={(kind) => void vote(m, kind)}
                    onLock={() =>
                      void lockMark(user!.id, m.id, m.status !== "locked").then(() => reload())
                    }
                    onEdit={() => beginEdit(m)}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className={styles.compose}>
        <div className={styles.sectionHead}>
          <h3>{editing ? "Edit mark" : "Propose"}</h3>
        </div>
        <p className={styles.lead}>
          {editing ? "Change the mechanic or the relationship, then save." : "Pick a category, then the mechanic."}
        </p>
        <MarkFields
          family={family}
          mechanicId={mechanicId}
          relation={relation}
          onFamily={(next) => {
            setFamily(next);
            setMechanicId("");
          }}
          onMechanic={setMechanicId}
          onRelation={setRelation}
        />

        {admin ? (
          <p className={styles.hint}>
            Not in the list?{" "}
            <button type="button" className={`btn-action ${styles.make}`} onClick={() => setMaking(true)}>
              New mark
            </button>
          </p>
        ) : null}
        <div className={styles.actions}>
          {editing ? (
            <button type="button" className={styles.cancel} onClick={cancelEdit} disabled={busy}>
              Cancel
            </button>
          ) : null}
          <button
            type="button"
            className={styles.submit}
            disabled={busy || !user || !selected}
            onClick={() => void submit()}
          >
            {busy ? "Saving…" : editing ? "Save mark" : selected ? `Propose ${selected.name}` : "Propose"}
          </button>
        </div>
        {making ? (
          <MarkEditor
            start={{ family }}
            onSaved={(mark, note) => {
              setMaking(false);
              setFamily(mark.family);
              setMechanicId(mark.id);
              setStatus(note);
            }}
            onClose={() => setMaking(false)}
          />
        ) : null}
        {!user ? <p className={styles.hint}>Sign in to propose or vote.</p> : null}
        {status ? <p className={styles.hint}>{status}</p> : null}
      </section>
    </div>
  );
}
