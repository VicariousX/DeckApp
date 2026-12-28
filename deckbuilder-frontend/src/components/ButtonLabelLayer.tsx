import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import type { ButtonLevel } from "./Button";
import { BUTTON_LABELS, buttonKeyFromElement, type ButtonLabelMap } from "../theme/buttonLabels";
import { useButtonLabels } from "../theme/ThemeProvider";

const WEIGHTS: ButtonLevel[] = ["primary", "support", "quiet", "choice", "plain"];

type Mark = {
  key: string;
  top: number;
  left: number;
  level: ButtonLevel | null;
  coded: ButtonLevel | null;
};

function codedLevel(el: HTMLElement): ButtonLevel | null {
  const stored = el.dataset.codedLevel;
  if (stored === "none") return null;
  if (WEIGHTS.includes(stored as ButtonLevel)) return stored as ButtonLevel;
  const found = WEIGHTS.find((level) => el.classList.contains(`weight-${level}`)) ?? null;
  el.dataset.codedLevel = found ?? "none";
  return found;
}

function paint(el: HTMLElement, level: ButtonLevel | null) {
  for (const name of WEIGHTS) {
    const on = name === level;
    if (el.classList.contains(`weight-${name}`) !== on) el.classList.toggle(`weight-${name}`, on);
  }
}

function labelable(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>("a[href], button, [role='button']")].filter(
    (el) =>
      el.dataset.choice == null &&
      el.dataset.chrome == null &&
      !el.classList.contains("button-label-badge") &&
      !el.closest(".button-label-menu"),
  );
}

/** Keeps the chosen levels on buttons that aren't a <Button>, which reads its own. */
function useLabelsOnPage(on: boolean, labels: ButtonLabelMap, pathname: string) {
  useEffect(() => {
    if (!on || !Object.keys(labels).length) return;
    let frame = 0;
    const run = () => {
      frame = 0;
      for (const el of labelable()) {
        if (el.dataset.buttonKey) continue;
        const chosen = labels[buttonKeyFromElement(el, pathname)];
        if (!chosen) continue;
        codedLevel(el);
        paint(el, chosen);
      }
    };
    const soon = () => {
      frame ||= requestAnimationFrame(run);
    };
    run();
    const observer = new MutationObserver(soon);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [on, labels, pathname]);
}

export function ButtonLabelLayer() {
  const { labelMode, labels, setButtonLabel } = useButtonLabels();
  const { pathname } = useLocation();
  useLabelsOnPage(!labelMode, labels, pathname);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const menuId = useId();
  const signature = useRef("");

  useEffect(() => {
    if (!labelMode) {
      setMarks([]);
      setOpen(null);
      return;
    }
    let frame = 0;
    let stopped = false;
    const scan = () => {
      if (stopped) return;
      const next: Mark[] = [];
      labelable().forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;
        const key = buttonKeyFromElement(el, pathname);
        const coded = codedLevel(el);
        const chosen = labels[key] ?? null;
        paint(el, chosen ?? coded);
        next.push({
          key,
          top: rect.top - 6,
          left: rect.right - 10,
          level: chosen ?? coded,
          coded,
        });
      });
      const nextSignature = next.map((mark) => `${mark.key}:${mark.top | 0}:${mark.left | 0}:${mark.level}`).join("|");
      if (nextSignature !== signature.current) {
        signature.current = nextSignature;
        setMarks(next);
      }
      frame = requestAnimationFrame(scan);
    };
    frame = requestAnimationFrame(scan);
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [labelMode, labels, pathname]);

  useEffect(() => {
    if (open == null) return;
    const close = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest(`#${CSS.escape(menuId)}, .button-label-badge`)) return;
      setOpen(null);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open, menuId]);

  if (!labelMode) return null;
  const current = open == null ? null : marks[open];

  return createPortal(
    <>
      {marks.map((mark, index) => {
        const letter = BUTTON_LABELS.find((item) => item.id === mark.level)?.mark ?? "·";
        return (
          <button
            key={`${mark.key}:${index}`}
            type="button"
            className="button-label-badge"
            data-choice=""
            aria-label={`Button level ${mark.level ?? "unset"}. Click to change.`}
            style={{ top: mark.top, left: mark.left }}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setOpen(index);
            }}
          >
            {letter}
          </button>
        );
      })}
      {current && (
        <div id={menuId} className="button-label-menu" role="listbox" aria-label="Button level" style={{ top: current.top + 22, left: Math.max(8, current.left - 140) }}>
          {BUTTON_LABELS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-choice=""
              role="option"
              aria-selected={item.id === current.level}
              onClick={() => {
                setButtonLabel(current.key, item.id);
                setOpen(null);
              }}
            >
              <b>{item.mark}</b>
              {item.label}
            </button>
          ))}
          <button
            type="button"
            data-choice=""
            onClick={() => {
              setButtonLabel(current.key, null);
              setOpen(null);
            }}
          >
            Page default{current.coded ? ` (${current.coded})` : ""}
          </button>
        </div>
      )}
    </>,
    document.body,
  );
}
