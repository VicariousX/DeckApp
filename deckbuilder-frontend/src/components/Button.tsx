import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, type LinkProps } from "react-router-dom";
import type { ButtonPhase } from "../theme/buttons";
import { BUTTON_LABELS, buttonKey, buttonName } from "../theme/buttonLabels";
import { useButtonLabels } from "../theme/ThemeProvider";

export type ButtonLevel = "primary" | "support" | "quiet" | "plain";

type Shared = {
  level?: ButtonLevel;
  /** Show a phase without a pointer. The page uses the same rules. */
  phase?: ButtonPhase;
  className?: string;
  children?: ReactNode;
};

type AsButton = Shared &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & { to?: undefined };
type AsLink = Shared & Omit<LinkProps, "className" | "children" | "to"> & { to: string };

function LabelMark({
  host,
  level,
  coded,
  onPick,
}: {
  host: HTMLElement;
  level: ButtonLevel;
  coded: ButtonLevel;
  onPick: (level: ButtonLevel | null) => void;
}) {
  const mark = BUTTON_LABELS.find((item) => item.id === level)?.mark ?? "·";
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState({ top: 0, left: 0 });
  const badge = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    const place = () => {
      const rect = host.getBoundingClientRect();
      setBox({ top: rect.top - 6, left: rect.right - 10 });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [host]);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && badge.current?.contains(target)) return;
      if (target instanceof Element && target.closest(`#${CSS.escape(menuId)}`)) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", close);
    return () => window.removeEventListener("pointerdown", close);
  }, [open, menuId]);

  return createPortal(
    <>
      <button
        ref={badge}
        type="button"
        className="button-label-badge"
        data-choice=""
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Button level ${level}. Click to change.`}
        style={{ top: box.top, left: box.left }}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((current) => !current);
        }}
      >
        {mark}
      </button>
      {open && (
        <div id={menuId} className="button-label-menu" role="listbox" aria-label="Button level" style={{ top: box.top + 22, left: Math.max(8, box.left - 140) }}>
          {BUTTON_LABELS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-choice=""
              role="option"
              aria-selected={item.id === level}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onPick(item.id);
                setOpen(false);
              }}
            >
              <b>{item.mark}</b>
              {item.label}
            </button>
          ))}
          <button
            type="button"
            data-choice=""
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onPick(null);
              setOpen(false);
            }}
          >
            Page default ({coded})
          </button>
        </div>
      )}
    </>,
    document.body,
  );
}

/**
 * The only button. Level picks the theme tokens. Pass `to` for a link.
 * Layout classes are fine. Color and border belong to the level.
 */
export function Button({ level = "primary", phase = "rest", className, children, ...props }: AsButton | AsLink) {
  const location = useLocation();
  const labels = useButtonLabels();
  const aria = typeof props["aria-label"] === "string" ? props["aria-label"] : undefined;
  const to = "to" in props && typeof props.to === "string" ? props.to : "";
  const key = buttonKey(location.pathname, buttonName(children, aria), to);
  const chosen = labels.labels[key];
  const shown = chosen ?? level;
  const classes = [`weight-${shown}`, className].filter(Boolean).join(" ");
  const preview = phase === "rest" ? undefined : phase;
  const marking = labels.labelMode && !("data-choice" in props) && !("data-chrome" in props);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const mark = marking && host ? (
    <LabelMark
      host={host}
      level={shown}
      coded={level}
      onPick={(next) => labels.setButtonLabel(key, next)}
    />
  ) : null;

  if ("to" in props && props.to) {
    const { to: href, ...linkProps } = props;
    return (
      <>
        <Link ref={setHost} to={href} className={classes} data-phase={preview} {...linkProps}>
          {children}
        </Link>
        {mark}
      </>
    );
  }
  const { type = "button", ...buttonProps } = props as AsButton;
  return (
    <>
      <button ref={setHost} type={type} className={classes} data-phase={preview} {...buttonProps}>
        {children}
      </button>
      {mark}
    </>
  );
}
