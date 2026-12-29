import type { ReactNode } from "react";
import { isValidElement } from "react";
import { BUTTON_TYPES, type ButtonType } from "./buttons";

export const BUTTON_LABELS: { id: ButtonType; label: string; mark: string }[] = BUTTON_TYPES.map(({ id, label }) => ({ id, label, mark: id === "main" ? "M" : id === "menu" ? "N" : label[0] }));

const TYPES = new Set(BUTTON_LABELS.map((item) => item.id));

export type ButtonLabelMap = Record<string, ButtonType>;

export function buttonKey(pathname: string, name: string, to = "") {
  return `${pathname}::${to}::${name}`;
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode };
    return textOf(props.children);
  }
  return "";
}

export function buttonName(children: ReactNode, ariaLabel?: string) {
  if (typeof ariaLabel === "string" && ariaLabel.trim()) return ariaLabel.trim().slice(0, 80);
  const text = textOf(children).replace(/\s+/g, " ").trim();
  return (text || "button").slice(0, 80);
}

/** Labels from before December 2026 named the older types, and would undo the ones buttons have now. They are left out. */
export function readButtonLabels(value: unknown): ButtonLabelMap {
  if (!value || typeof value !== "object") return {};
  const next: ButtonLabelMap = {};
  for (const [key, type] of Object.entries(value)) {
    if (typeof key === "string" && TYPES.has(type as ButtonType)) next[key] = type as ButtonType;
  }
  return next;
}

export function buttonKeyFromElement(el: HTMLElement, pathname: string) {
  const marked = el.dataset.buttonKey;
  if (marked) return marked;
  const aria = el.getAttribute("aria-label") ?? undefined;
  let to = "";
  if (el instanceof HTMLAnchorElement) {
    const raw = el.getAttribute("href") ?? "";
    if (raw.startsWith("http")) {
      try {
        const url = new URL(raw);
        to = `${url.pathname}${url.search}`;
      } catch {
        to = raw;
      }
    } else {
      to = raw;
    }
  }
  return buttonKey(pathname, buttonName(el.textContent ?? "", aria), to);
}
