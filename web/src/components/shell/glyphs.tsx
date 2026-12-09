import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: "0 0 20 20",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
});

export const LockGlyph = ({ size = 13, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="4.5" y="9" width="11" height="7.5" rx="2" />
    <path d="M7 9V6.5a3 3 0 0 1 6 0V9" />
  </svg>
);

export const ChevronDownGlyph = ({ size = 12, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M5 8l5 5 5-5" />
  </svg>
);

export const PencilGlyph = ({ size = 13, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M13.5 3.5l3 3L7 16l-4 1 1-4z" />
  </svg>
);

export const SearchIconGlyph = ({ size = 16, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="9" cy="9" r="5.5" />
    <path d="M13.2 13.2L17 17" />
  </svg>
);

export const PlusGlyph = ({ size = 14, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M10 4v12M4 10h12" />
  </svg>
);
