import type { ReactNode } from "react";

function icon(paths: ReactNode) {
  return function ToolIcon({ size = 16 }: { size?: number }) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {paths}
      </svg>
    );
  };
}

export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const MinusIcon = icon(<path d="M5 12h14" />);
export const UpIcon = icon(<path d="m6 14 6-6 6 6" />);
export const DownIcon = icon(<path d="m6 10 6 6 6-6" />);
export const FlipIcon = icon(<path d="M4 9h13l-3-3M20 15H7l3 3" />);
export const PageIcon = icon(<path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" />);
export const TrashIcon = icon(<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />);
export const LockIcon = icon(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const UnlockIcon = icon(<><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>);
export const SearchIcon = icon(<><circle cx="11" cy="11" r="6" /><path d="m20 20-4-4" /></>);
export const ExpandIcon = icon(<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />);
export const ShrinkIcon = icon(<path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />);
export const OutlineIcon = icon(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16M5.500 8.500h1M5.500 12h1" /></>);
