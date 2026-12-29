import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { isProxyAdmin } from "../lib/proxyAdmin";
import { namesFromList } from "../lib/proxyCard";
import { downloadBlob } from "../lib/proxyImages";
import { useProxyTemplates } from "../hooks/useProxyTemplates";
import { deleteProxyCard, ensureDefaultProxySet, listProxyCards, type ProxySet, type ProxySetCard } from "../services/proxySetService";
import { Button } from "../components/Button";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ErrorNotice } from "../components/ErrorNotice";
import { Modal } from "../components/Modal";
import { ProxyEditor, type EditorStart } from "../components/proxy/ProxyEditor";
import { ProxyImport, type ImportItem } from "../components/proxy/ProxyImport";
import { TemplateEditor } from "../components/proxy/TemplateEditor";
import styles from "../components/proxy/Proxy.module.css";

type View = { at: "set" } | { at: "card"; start: EditorStart } | { at: "templates" };

export function ProxySetPage() {
  const { user, loading } = useAuth();
  const allowed = Boolean(user && isProxyAdmin(user));
  const userId = user?.id;
  const [set, setSet] = useState<ProxySet | null>(null);
  const [cards, setCards] = useState<ProxySetCard[] | null>(null);
  const [view, setView] = useState<View>({ at: "set" });
  const [items, setItems] = useState<ImportItem[]>([]);
  const [find, setFind] = useState("");
  const [list, setList] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const [removing, setRemoving] = useState<ProxySetCard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const { templates, error: templateError, save, remove: removeTemplate } = useProxyTemplates(allowed);

  const load = useCallback(async () => {
    if (!userId) return;
    const { set: found, error: failed } = await ensureDefaultProxySet(userId);
    if (!found) {
      setError(failed ?? "The proxy set could not be loaded.");
      return;
    }
    setSet(found);
    const { cards: rows, error: listFailed } = await listProxyCards(found.id);
    setError(listFailed);
    if (!listFailed) setCards(rows);
  }, [userId]);

  useEffect(() => {
    if (!allowed) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the state is set once the set arrives
    void load();
  }, [allowed, load]);

  function keep(card: ProxySetCard) {
    setCards((all) => [...(all ?? []).filter((c) => c.id !== card.id), card].sort((a, b) => a.name.localeCompare(b.name)));
  }

  function take(files: Iterable<File>) {
    const images = [...files].filter((f) => f.type.startsWith("image/"));
    if (!images.length) {
      setError("Those files are not images.");
      return;
    }
    setInfo("");
    setItems((all) => [...all, ...images.map((file) => ({ file }))]);
  }

  async function remove(card: ProxySetCard) {
    setRemoving(null);
    const before = cards;
    setCards((all) => all?.filter((c) => c.id !== card.id) ?? null);
    const { error: failed } = await deleteProxyCard(card.id);
    if (failed) {
      setCards(before);
      setError(`${card.name} was not removed. ${failed}`);
      return;
    }
    setInfo(`${card.name} removed.`);
    // The card is gone from the set either way; this clears its stored images.
    await fetch(`/api/proxy-art?oracle_id=${encodeURIComponent(card.oracle_id)}`, { method: "DELETE" }).catch(() => undefined);
  }

  async function download(card: ProxySetCard) {
    try {
      const sides = [[card.image_url, card.name], [card.back_image_url, `${card.name} back`]] as const;
      for (const [url, name] of sides) {
        if (!url) continue;
        const res = await fetch(url);
        if (!res.ok) throw new Error();
        downloadBlob(await res.blob(), name);
      }
    } catch {
      setError(`${card.name} could not be downloaded.`);
    }
  }

  if (loading) return null;
  if (!allowed) return <Navigate to="/login" replace />;

  const shown = (cards ?? []).filter((c) => c.name.toLowerCase().includes(find.trim().toLowerCase()));
  const ready = Boolean(set && cards && templates.length);

  return (
    <div className={styles.page}>
      {view.at === "card" && set && (
        <ProxyEditor
          setId={set.id}
          cards={cards ?? []}
          start={view.start}
          templates={templates}
          onSaveTemplate={save}
          onDeleteTemplate={removeTemplate}
          onSaved={(card, note) => {
            keep(card);
            setInfo(note);
            setView({ at: "set" });
          }}
          onClose={() => setView({ at: "set" })}
        />
      )}
      {view.at === "templates" && (
        <TemplateEditor templates={templates} startId={templates[0].id} on={null} backLabel="Back to set" onSave={save} onDelete={removeTemplate} onClose={() => setView({ at: "set" })} />
      )}

      {/* The set stays in place behind the editors, so images waiting to be saved are still there after. */}
      <div
        hidden={view.at !== "set"}
        onDragOver={(e) => {
          if (!ready || !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={(e) => {
          if (!ready) return;
          e.preventDefault();
          setDropping(false);
          take(e.dataTransfer.files);
        }}
      >
        <div className={styles.bar}>
          <div>
            <h1>Proxy set</h1>
            <p className={styles.note}>{cards ? `${cards.length} card${cards.length === 1 ? "" : "s"}. Everyone can pick these as a card's art.` : "Loading…"}</p>
          </div>
          <span className={styles.grow} />
          {(cards?.length ?? 0) > 8 && <input className={`${styles.input} ${styles.barInput}`} type="search" aria-label="Find a card" placeholder="Find a card" value={find} onChange={(e) => setFind(e.target.value)} />}
          <Button kind="action" disabled={!ready} onClick={() => setView({ at: "templates" })}>Templates</Button>
          <Button kind="action" disabled={!ready} onClick={() => setList("")}>From a list</Button>
          <Button kind="main" disabled={!ready} onClick={() => setView({ at: "card", start: {} })}>Make a proxy</Button>
        </div>
        <ErrorNotice message={error ?? templateError} onRetry={cards ? undefined : () => void load()} onDismiss={error ? () => setError(null) : undefined} />
        {info && <p className={styles.note} role="status" style={{ marginBottom: "0.8rem" }}>{info}</p>}

        {items.length > 0 && set && (
          <ProxyImport
            items={items}
            setId={set.id}
            cards={cards ?? []}
            templates={templates}
            onSaved={keep}
            onDesign={(file, name) => setView({ at: "card", start: { file, name } })}
            onClose={() => setItems([])}
          />
        )}

        <ul className={styles.gallery}>
          <li>
            <div className={`${styles.drop} ${styles.dropTall} ${dropping ? styles.dropping : ""}`}>
              <strong>Drop images here</strong>
              <p className={styles.note}>One or many. A file named after a card finds that card.</p>
              <Button kind="action" disabled={!ready} onClick={() => fileInput.current?.click()}>Choose files</Button>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) take(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
          </li>
          {shown.map((card) => (
            <li key={card.id} className={styles.card}>
              <button type="button" className={styles.face} aria-label={`Edit ${card.name}`} disabled={!ready} onClick={() => setView({ at: "card", start: { saved: card } })}>
                <img src={card.image_url} alt="" loading="lazy" />
              </button>
              <p className={styles.cardName}>{card.name}</p>
              <div className={styles.cardTools}>
                <Button kind="action" disabled={!ready} onClick={() => setView({ at: "card", start: { saved: card } })}>Edit</Button>
                <Button kind="action" onClick={() => void download(card)}>Download</Button>
                <Button kind="action" className="is-danger" onClick={() => setRemoving(card)}>Remove</Button>
              </div>
            </li>
          ))}
        </ul>
        {find && !shown.length && <p className={styles.note}>No card in the set matches “{find}”.</p>}
      </div>

      {list !== null && (
        <Modal onClose={() => setList(null)} style={{ width: "min(460px, 92vw)", flex: "0 1 auto", margin: "auto" }}>
          <form
            className={`${styles.page} ${styles.column}`}
            onSubmit={(e) => {
              e.preventDefault();
              setItems((all) => [...all, ...namesFromList(list).map((name) => ({ name }))]);
              setList(null);
            }}
          >
            <h2 style={{ margin: 0 }}>Make proxies from a list</h2>
            <p className={styles.note}>Paste card names or a decklist. Each card starts with its own art and a template, and nothing is saved until you say so.</p>
            <textarea className={styles.input} rows={8} aria-label="Card names" placeholder={"1 Sol Ring\n4 Lightning Bolt\nSerra Ascendant"} value={list} onChange={(e) => setList(e.target.value)} />
            <Button kind="main" type="submit" disabled={!namesFromList(list).length}>Continue</Button>
          </form>
        </Modal>
      )}
      {removing && (
        <ConfirmDialog
          title={`Remove ${removing.name}?`}
          message="Its images are deleted from the set. People who already chose this art keep their copy."
          confirmLabel="Remove"
          onConfirm={() => void remove(removing)}
          onCancel={() => setRemoving(null)}
        />
      )}
    </div>
  );
}
