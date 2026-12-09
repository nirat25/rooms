// Small interface glyphs used inside controls. 16 x 16 grid, round caps, one style.
// The 24 room icons live in ./icons.
import type { SVGProps } from "react";

type P = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number };

function G({ size = 16, strokeWidth = 1.7, ...rest }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    />
  );
}

export const BackGlyph = (p: P) => (
  <G {...p}>
    <path d="M13 8H3M7 4 3 8l4 4" />
  </G>
);
export const ForwardGlyph = (p: P) => (
  <G {...p}>
    <path d="M3 8h10M9 4l4 4-4 4" />
  </G>
);
export const RoomsGlyph = (p: P) => (
  <G {...p}>
    <rect x="2.5" y="2.5" width="9" height="6" rx="1.6" />
    <rect x="4.5" y="7.5" width="9" height="6" rx="1.6" />
  </G>
);
export const FilterGlyph = ({ size = 14, ...p }: P) => (
  <G size={size} strokeWidth={1.6} {...p}>
    <path d="M2.5 4h11M4.5 8h7M6.5 12h3" />
  </G>
);
export const SearchGlyph = (p: P) => (
  <G {...p}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="m10.5 10.5 3 3" />
  </G>
);
export const CloseGlyph = ({ size = 10, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true" {...p}>
    <path d="m1.5 1.5 7 7M8.5 1.5l-7 7" />
  </svg>
);
export const ChevronGlyph = ({ size = 11, ...p }: P) => (
  <svg width={size} height={size} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...p}>
    <path d="m2.5 4.5 3.5 3.5 3.5-3.5" />
  </svg>
);
