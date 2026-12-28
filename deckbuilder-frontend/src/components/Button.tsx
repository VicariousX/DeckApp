import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, useLocation, type LinkProps } from "react-router-dom";
import type { ButtonPhase } from "../theme/buttons";
import { buttonKey, buttonName } from "../theme/buttonLabels";
import { useButtonLabels } from "../theme/ThemeProvider";

export type ButtonLevel = "primary" | "support" | "quiet" | "choice" | "plain";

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
  const shown = labels.labels[key] ?? level;
  const classes = [`weight-${shown}`, className].filter(Boolean).join(" ");
  const preview = phase === "rest" ? undefined : phase;

  if ("to" in props && props.to) {
    const { to: href, ...linkProps } = props;
    return (
      <Link to={href} className={classes} data-phase={preview} data-button-key={key} data-coded-level={level} {...linkProps}>
        {children}
      </Link>
    );
  }
  const { type = "button", ...buttonProps } = props as AsButton;
  return (
    <button type={type} className={classes} data-phase={preview} data-button-key={key} data-coded-level={level} {...buttonProps}>
      {children}
    </button>
  );
}
