import type { ReactNode } from "react";
import { isValidElement } from "react";
import type { ButtonLevel } from "../components/Button";

export const BUTTON_LABELS: { id: ButtonLevel; label: string; mark: string }[] = [
  { id: "primary", label: "Primary", mark: "P" },
  { id: "support", label: "Support", mark: "S" },
  { id: "quiet", label: "Quiet", mark: "Q" },
  { id: "choice", label: "Choice", mark: "C" },
  { id: "plain", label: "Plain", mark: "·" },
];

const LEVELS = new Set(BUTTON_LABELS.map((item) => item.id));

export type ButtonLabelMap = Record<string, ButtonLevel>;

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

export function readButtonLabels(value: unknown): ButtonLabelMap {
  if (!value || typeof value !== "object") return {};
  const next: ButtonLabelMap = {};
  for (const [key, level] of Object.entries(value)) {
    if (typeof key === "string" && LEVELS.has(level as ButtonLevel)) next[key] = level as ButtonLevel;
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
