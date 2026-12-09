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

export const ListGlyph = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <path d="M7 5.5h9M7 10h9M7 14.5h9" />
    <path d="M3.6 5.5h.01M3.6 10h.01M3.6 14.5h.01" />
  </svg>
);

export const RingGlyph = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <rect x="6.5" y="4.5" width="7" height="11" rx="2" />
    <path d="M3.5 7v6M16.5 7v6" />
  </svg>
);

export const PeopleGlyph = ({ size = 18, ...p }: P) => (
  <svg {...base(size)} {...p}>
    <circle cx="8" cy="7.5" r="2.7" />
    <path d="M3 16c.4-2.7 2.5-4.2 5-4.2s4.6 1.5 5 4.2" />
    <path d="M13 5.2a2.4 2.4 0 0 1 0 4.6M14.6 12c1.3.5 2.1 1.8 2.4 3.6" />
  </svg>
);
