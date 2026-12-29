import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link, useLocation, type LinkProps } from "react-router-dom";
import type { ButtonType } from "../theme/buttons";
import { buttonKey, buttonName } from "../theme/buttonLabels";
import { useButtonLabels } from "../theme/ThemeProvider";

type Shared = {
  /** What the button is for. Types are described at the top of theme/buttons.css. */
  kind?: ButtonType;
  className?: string;
  children?: ReactNode;
};

type AsButton = Shared &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & { to?: undefined };
type AsLink = Shared & Omit<LinkProps, "className" | "children" | "to"> & { to: string };

/**
 * A button of one of the five types. Pass `to` for a link.
 * Layout classes are fine. Color and border belong to the type.
 */
export function Button({ kind = "main", className, children, ...props }: AsButton | AsLink) {
  const location = useLocation();
  const labels = useButtonLabels();
  const aria = typeof props["aria-label"] === "string" ? props["aria-label"] : undefined;
  const to = "to" in props && typeof props.to === "string" ? props.to : "";
  const key = buttonKey(location.pathname, buttonName(children, aria), to);
  const shown = labels.labels[key] ?? kind;
  const classes = [`btn-${shown}`, className].filter(Boolean).join(" ");

  if ("to" in props && props.to) {
    const { to: href, ...linkProps } = props;
    return (
      <Link to={href} className={classes} data-button-key={key} data-coded-type={kind} {...linkProps}>
        {children}
      </Link>
    );
  }
  const { type = "button", ...buttonProps } = props as AsButton;
  return (
    <button type={type} className={classes} data-button-key={key} data-coded-type={kind} {...buttonProps}>
      {children}
    </button>
  );
}
