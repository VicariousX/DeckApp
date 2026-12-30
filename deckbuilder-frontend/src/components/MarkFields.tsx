import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AGENCY, AGENCY_LABEL, MECHANICS, mechanicById, usedFamilies, type Agency, type MechanicFamily } from "../lib/mechanics/catalog";
import { useCatalog } from "../hooks/useCatalog";
import styles from "./MechanicMarkPicker.module.css";

type Props = {
  family: MechanicFamily | "";
  mechanicId: string;
  relation: Agency;
  onFamily: (family: MechanicFamily) => void;
  onMechanic: (id: string) => void;
  onRelation: (relation: Agency) => void;
};

/** The fields that make a mark, the same for a card and for a combo: category, mechanic, relationship. */
export function MarkFields({ family, mechanicId, relation, onFamily, onMechanic, onRelation }: Props) {
  useCatalog();
  const subs = family ? MECHANICS.filter((m) => m.family === family) : [];
  const selected = mechanicId ? mechanicById(mechanicId) : undefined;
  return (
    <>
      <ThemeSelect
        label="Category"
        placeholder="Choose a category"
        value={family}
        options={usedFamilies().map((f) => ({ id: f.id, label: f.label }))}
        onChange={(id) => onFamily(id as MechanicFamily)}
      />
      <ThemeSelect
        label="Mechanic"
        placeholder={family ? "Choose a mechanic" : "Choose a category first"}
        value={mechanicId}
        disabled={!family}
        options={subs.map((m) => ({ id: m.id, label: m.name, hint: m.hint }))}
        onChange={onMechanic}
      />
      {selected ? (
        <p className={styles.preview}>
          <strong>{selected.name}</strong>
          <span>{AGENCY_LABEL[relation]}</span>
        </p>
      ) : null}
      <div className={styles.axis}>
        <div className={styles.axisLabel}>
          <span>Relationship</span>
        </div>
        <div className={styles.seg} role="group" aria-label="Relationship">
          {AGENCY.map((id) => (
            <button key={id} type="button" className="btn-choice" aria-pressed={relation === id} onClick={() => onRelation(id)}>
              {AGENCY_LABEL[id]}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function ThemeSelect({
  label,
  placeholder,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  options: { id: string; label: string; hint?: string }[];
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [box, setBox] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: PointerEvent) {
      const target = e.target as Node;
      if (root.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, [open]);

  const shown = useMemo(() => {
    const s = filter.trim().toLowerCase();
    if (!s) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(s) || o.hint?.toLowerCase().includes(s)
    );
  }, [filter, options]);

  const current = options.find((o) => o.id === value);

  function place() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom;
    const above = rect.top;
    const up = below < 180 && above > below;
    const maxHeight = Math.max(120, Math.min(256, (up ? above : below) - 12));
    setBox({
      top: up ? Math.max(8, rect.top - maxHeight - 4) : rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      maxHeight,
    });
  }

  function toggle() {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    place();
    setFilter("");
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const onMove = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      place();
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = menuRef.current;
    if (!el) return;
    const stop = (e: WheelEvent) => {
      e.stopPropagation();
    };
    el.addEventListener("wheel", stop, { passive: true });
    return () => el.removeEventListener("wheel", stop);
  }, [open, box]);

  return (
    <div className={styles.field} ref={root}>
      <span className={styles.fieldLabel}>{label}</span>
      <button
        ref={button}
        type="button"
        className={styles.selectBtn}
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={toggle}
      >
        <span className={current ? undefined : styles.placeholder}>
          {current?.label ?? placeholder}
        </span>
        <i className={styles.caret} />
      </button>
      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              className={styles.menu}
              role="listbox"
              data-panel-scroll=""
              data-own-escape=""
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.stopPropagation();
                setOpen(false);
              }}
              style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight, zIndex: 8000 }}
              onWheel={(e) => e.stopPropagation()}
            >
          {options.length > 8 ? (
            <input
              className={styles.menuSearch}
              value={filter}
              placeholder="Filter"
              aria-label={`Filter ${label}`}
              autoFocus
              onChange={(e) => setFilter(e.target.value)}
            />
          ) : null}
          <div className={styles.menuList}>
            {shown.length === 0 ? (
              <p className={styles.empty}>Nothing matches.</p>
            ) : (
              shown.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="option"
                  aria-selected={o.id === value}
                  className={`btn-menu ${o.id === value ? styles.optionOn : styles.option}`}
                  onClick={() => {
                    onChange(o.id);
                    setOpen(false);
                  }}
                >
                  <span>{o.label}</span>
                  {o.hint ? <small>{o.hint}</small> : null}
                </button>
              ))
            )}
          </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
