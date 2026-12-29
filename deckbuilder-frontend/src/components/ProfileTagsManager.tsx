import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import {
  createProfileTag,
  deleteProfileTag,
  importDrawerNames,
  listProfileTags,
  renameProfileTag,
  type ProfileTag,
} from "../services/profileTags";
import styles from "../pages/LoginPage.module.css";

export function ProfileTagsManager() {
  const { user } = useAuth();
  const [tags, setTags] = useState<ProfileTag[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    void listProfileTags(user.id).then(({ tags: rows, error: err }) => {
      setTags(rows);
      setError(err);
    });
  }, [user]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!user || busy || !name.trim()) return;
    setBusy(true);
    const { tag, error: err } = await createProfileTag(user.id, name);
    setBusy(false);
    if (err || !tag) {
      setError(err ?? "Could not create tag.");
      return;
    }
    setName("");
    setError(null);
    setTags((cur) => [...cur, tag].sort((a, b) => a.name.localeCompare(b.name)));
  }

  async function onImport() {
    if (!user || busy) return;
    setBusy(true);
    const { tags: rows, error: err } = await importDrawerNames(user.id);
    setBusy(false);
    if (err) {
      setError(err);
      return;
    }
    setError(null);
    setTags(rows);
  }

  async function onRename(tag: ProfileTag, next: string) {
    const trimmed = next.trim();
    if (!trimmed || trimmed === tag.name) return;
    const { error: err } = await renameProfileTag(tag.id, trimmed);
    if (err) {
      setError(err);
      return;
    }
    setTags((cur) =>
      cur
        .map((row) => (row.id === tag.id ? { ...row, name: trimmed } : row))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  }

  async function onDelete(tag: ProfileTag) {
    const { error: err } = await deleteProfileTag(tag.id);
    if (err) {
      setError(err);
      return;
    }
    setTags((cur) => cur.filter((row) => row.id !== tag.id));
  }

  return (
    <>
      <h1 className={styles.title}>Tags</h1>
      <p className={styles.subtitle}>
        These tags show up the next time you open a deck. A tag you create inside one deck stays on that deck only.
        A card in a drawer with the same name gets that tag automatically.
      </p>
      <form className={styles.field} onSubmit={(e) => void onCreate(e)}>
        <label className={styles.label} htmlFor="profile-tag">
          New tag
        </label>
        <input
          id="profile-tag"
          className={styles.input}
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className={(styles.primaryBtn + " btn-action")} disabled={busy || !name.trim()}>
          {busy ? "Adding…" : "Add tag"}
        </button>
      </form>
      <button type="button" className={(styles.secondaryBtn + " btn-action")} disabled={busy} onClick={() => void onImport()}>
        Import drawer names
      </button>
      {error && <p className={styles.subtitle}>{error}</p>}
      {tags.length === 0 && !error && <p className={styles.subtitle}>No profile tags yet.</p>}
      <ul className={styles.field}>
        {tags.map((tag) => (
          <ProfileTagRow key={tag.id} tag={tag} onRename={onRename} onDelete={onDelete} />
        ))}
      </ul>
    </>
  );
}

function ProfileTagRow({
  tag,
  onRename,
  onDelete,
}: {
  tag: ProfileTag;
  onRename: (tag: ProfileTag, name: string) => void;
  onDelete: (tag: ProfileTag) => void;
}) {
  const [value, setValue] = useState(tag.name);
  return (
    <li style={{ display: "flex", gap: "0.4rem", alignItems: "center", marginBottom: "0.4rem" }}>
      <input
        className={styles.input}
        value={value}
        maxLength={40}
        aria-label={`Rename ${tag.name}`}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => onRename(tag, value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onRename(tag, value);
          }
        }}
      />
      <button type="button" className={`is-danger ${(styles.secondaryBtn + " btn-action")}`} onClick={() => onDelete(tag)}>
        Delete
      </button>
    </li>
  );
}
