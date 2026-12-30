import { useEffect, useRef, useState } from "react";
import { averageColor, type OverlayTemplate } from "../../lib/overlayTemplates";
import { fieldsFromCard, hasBackFace } from "../../lib/proxyCard";
import { emptyDraft, toDesign, withArt } from "../../lib/proxyDesign";
import { cardForFile, downloadBlob, fitForUpload, loadArt, loadLinkedArt, ownArtUrl, readFileName, uploadProxyImage } from "../../lib/proxyImages";
import { proxyBlob } from "../../lib/proxyRender";
import { fetchNamedCard } from "../../lib/scryfallApi";
import { loadProxyDesign, saveProxyDesign, upsertProxyCard, type ProxyCardDesign, type ProxySetCard } from "../../services/proxySetService";
import type { ScryfallCard } from "../../types/scryfallCard";
import { Button } from "../Button";
import { CardNameField } from "./CardNameField";
import styles from "./Proxy.module.css";

/** Images from files, or card names whose own art is used. */
export type ImportItem = { file: File } | { name: string };

type Row = {
  key: number;
  shown: string;
  preview: string;
  file: Blob | null;
  artUrl: string;
  img: HTMLImageElement | null;
  card: ScryfallCard | null;
  side: "front" | "back";
  state: "looking" | "ready" | "saving";
  problem: string;
};

let nextKey = 1;

export function ProxyImport({
  items,
  setId,
  cards,
  templates,
  onSaved,
  onDesign,
  onClose,
}: {
  items: ImportItem[];
  setId: string;
  cards: ProxySetCard[];
  templates: OverlayTemplate[];
  onSaved: (card: ProxySetCard) => void;
  onDesign: (file: Blob, name: string | undefined) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  // A list of names has only art, so it starts with a template. Files start as finished cards.
  const [templateId, setTemplateId] = useState(() => ("name" in items[0] ? templates[0]?.id ?? "" : ""));
  const [busy, setBusy] = useState(false);
  const taken = useRef(0);

  function patch(key: number, change: Partial<Row>) {
    setRows((all) => all.map((row) => (row.key === key ? { ...row, ...change } : row)));
  }

  useEffect(() => {
    const fresh = items.slice(taken.current);
    if (!fresh.length) return;
    taken.current = items.length;
    const added = fresh.map((item) => {
      const read = "file" in item ? readFileName(item.file.name) : { name: item.name, side: "front" as const };
      const row: Row = {
        key: nextKey++,
        shown: "file" in item ? item.file.name : item.name,
        preview: "file" in item ? URL.createObjectURL(item.file) : "",
        file: null,
        artUrl: "",
        img: null,
        card: null,
        side: read.side,
        state: "looking",
        problem: "",
      };
      return { item, row, name: read.name };
    });
    void (async () => {
      setRows((all) => [...all, ...added.map((a) => a.row)]);
      // One at a time, to stay within the card service's limits.
      for (const { item, row, name } of added) {
        try {
          if ("file" in item) {
            const img = await loadArt(row.preview);
            const file = await fitForUpload(item.file, img);
            const card = await cardForFile(name);
            patch(row.key, { img, file, card, side: card && hasBackFace(card) ? row.side : "front", state: "ready" });
          } else {
            const { card, error } = await fetchNamedCard(name);
            const own = card && ownArtUrl(card);
            if (!card || !own) throw new Error(error ?? "No art was found.");
            const art = await loadLinkedArt(own, card.oracle_id || card.id);
            patch(row.key, { img: art.img, artUrl: art.url, preview: art.url, card, state: "ready" });
          }
        } catch (err) {
          patch(row.key, { state: "ready", problem: err instanceof Error ? err.message : "This one could not be opened." });
        }
      }
    })();
  }, [items]);

  async function name(row: Row, picked: string) {
    const { card, error } = await fetchNamedCard(picked);
    patch(row.key, card ? { card, problem: "", side: hasBackFace(card) ? row.side : "front" } : { problem: error ?? "That card was not found." });
  }

  function made(row: Row) {
    const draft = withArt(emptyDraft(fieldsFromCard(row.card!, row.side), templateId), row.img!, { file: row.file ?? undefined, url: row.artUrl });
    return { ...draft, finished: !templateId, artColor: averageColor(row.img!) };
  }

  const template = templates.find((t) => t.id === templateId);
  const ready = rows.filter((row) => row.state === "ready" && row.card && row.img);
  const looking = rows.some((row) => row.state === "looking");

  async function save() {
    setBusy(true);
    const known = new Map(cards.map((c) => [c.oracle_id, c]));
    // Fronts first, so a back dropped with its front has a card to go on.
    const queue = [...ready].sort((a, b) => Number(a.side === "back") - Number(b.side === "back"));
    for (const row of queue) {
      const card = row.card!;
      const oracleId = (card.oracle_id || card.id).toLowerCase();
      patch(row.key, { state: "saving", problem: "" });
      try {
        const before = known.get(oracleId);
        if (row.side === "back" && !before) throw new Error("Add the front of this card first.");
        const draft = made(row);
        const image = await uploadProxyImage(templateId ? await proxyBlob(toDesign(draft, template)) : row.file ?? row.artUrl, oracleId, row.side);
        const artUrl = row.artUrl || (templateId ? await uploadProxyImage(row.file!, oracleId, "art") : image);
        const design: ProxyCardDesign = {
          ...(before ? await loadProxyDesign(before) : {}),
          [row.side]: {
            image_url: image,
            art_url: artUrl,
            finished: draft.finished,
            template: template ?? null,
            fields: draft.fields,
            hide_reminders: false,
            offset: draft.offset,
            scale: draft.scale,
            art_color: draft.artColor,
          },
        };
        const { card: saved, error } = await upsertProxyCard(setId, {
          oracle_id: oracleId,
          name: card.name,
          image_url: row.side === "front" ? image : before!.image_url,
          back_image_url: row.side === "back" ? image : undefined,
        });
        if (error || !saved) throw new Error(error ?? "Not saved.");
        await saveProxyDesign(oracleId, design);
        known.set(oracleId, saved);
        onSaved(saved);
        setRows((all) => all.filter((r) => r.key !== row.key));
      } catch (err) {
        patch(row.key, { state: "ready", problem: err instanceof Error ? err.message : "Not saved." });
      }
    }
    setBusy(false);
  }

  async function download() {
    setBusy(true);
    for (const row of ready) {
      try {
        const draft = made(row);
        downloadBlob(await proxyBlob(toDesign(draft, template)), draft.fields.name);
      } catch {
        patch(row.key, { problem: "This one could not be made." });
      }
    }
    setBusy(false);
  }

  const unnamed = rows.filter((row) => row.state === "ready" && !row.card).length;

  return (
    <section className={`${styles.panel} ${styles.tray}`} aria-label="Waiting to be saved">
      <div className={styles.bar}>
        <strong>{rows.length ? `${rows.length} waiting to be saved` : "All saved"}</strong>
        <p className={styles.note} role="status">
          {looking ? "Finding their cards…" : unnamed ? `${unnamed} ${unnamed === 1 ? "needs" : "need"} a card name` : ""}
        </p>
        <span className={styles.grow} />
        <select className={`${styles.input} ${styles.barInput}`} aria-label="Save them as" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          <option value="">Finished cards, as they are</option>
          {templates.map((t) => <option key={t.id} value={t.id}>Art with {t.name}</option>)}
        </select>
        <Button kind="action" disabled={busy} onClick={onClose}>{rows.length ? "Clear" : "Close"}</Button>
        <Button kind="action" disabled={busy || looking || !ready.length} onClick={() => void download()}>Download</Button>
        <Button kind="main" disabled={busy || looking || !ready.length} onClick={() => void save()}>{busy ? "Working…" : `Save ${ready.length}`}</Button>
      </div>
      <ul className={styles.rows}>
        {rows.map((row) => (
          <li key={row.key}>
            {templateId && row.card && row.img ? <RowPreview row={row} make={made} template={template} /> : row.preview ? <img src={row.preview} alt={row.shown} className={styles.canvas} style={{ aspectRatio: "5 / 7", objectFit: "cover", borderRadius: "4.75% / 3.4%" }} /> : null}
            <CardNameField label={`Card for ${row.shown}`} value={row.card?.name ?? ""} placeholder={row.state === "looking" ? "Looking…" : `Which card is ${row.shown}?`} onPick={(picked) => void name(row, picked)} />
            {row.card && hasBackFace(row.card) && (
              <select className={styles.input} aria-label={`Side of ${row.card.name}`} value={row.side} onChange={(e) => patch(row.key, { side: e.target.value as Row["side"] })}>
                <option value="front">Front</option>
                <option value="back">Back</option>
              </select>
            )}
            {row.problem ? (
              <p className={`${styles.note} ${styles.warn}`} role="alert">{row.problem}</p>
            ) : row.card && row.side === "front" && cards.some((c) => c.oracle_id === (row.card!.oracle_id || row.card!.id).toLowerCase()) ? (
              <p className={styles.note}>Replaces the one in the set</p>
            ) : null}
            <div className={styles.cardTools}>
              {row.file && <Button kind="action" disabled={busy} onClick={() => { onDesign(row.file!, row.card?.name); setRows((all) => all.filter((r) => r.key !== row.key)); }}>Design</Button>}
              <Button kind="action" disabled={busy} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}>Skip</Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RowPreview({ row, make, template }: { row: Row; make: (row: Row) => ReturnType<typeof emptyDraft>; template: OverlayTemplate | undefined }) {
  const canvas = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    let url = "";
    let cancelled = false;
    void proxyBlob(toDesign(make(row), template)).then((blob) => {
      if (cancelled || !canvas.current) return;
      url = URL.createObjectURL(blob);
      canvas.current.src = url;
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // Only what changes the picture: the parent passes a new `make` on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.card, row.side, row.img, template]);
  return <img ref={canvas} alt={row.shown} className={styles.canvas} style={{ aspectRatio: "5 / 7", borderRadius: "4.75% / 3.4%" }} />;
}
