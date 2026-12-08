import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, type LinkProps } from "react-router-dom";
import type { ButtonPhase } from "../theme/buttons";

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

/**
 * The only button. Level picks the theme tokens. Pass `to` for a link.
 * Layout classes are fine. Color and border belong to the level.
 */
export function Button({ level = "primary", phase = "rest", className, children, ...props }: AsButton | AsLink) {
  const classes = [`weight-${level}`, className].filter(Boolean).join(" ");
  const preview = phase === "rest" ? undefined : phase;
  if ("to" in props && props.to) {
    const { to, ...linkProps } = props;
    return (
      <Link to={to} className={classes} data-phase={preview} {...linkProps}>
        {children}
      </Link>
    );
  }
  const { type = "button", ...buttonProps } = props as AsButton;
  return (
    <button type={type} className={classes} data-phase={preview} {...buttonProps}>
      {children}
    </button>
  );
}
