// Generated from the approved design's 24 room icons (round 8f). One style: 20 x 20 grid, 1.5 px stroke.
// Edit by hand from here on; the source of truth is this file.
import type { ReactNode, SVGProps } from "react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { size?: number; title?: string };

function Svg({ size = 20, title, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? "img" : undefined} aria-label={title} {...rest}>
      {children}
    </svg>
  );
}

export function RocketIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 2.4c3.1 1.6 4.7 4.6 4.6 8.1l-2.1 2.3h-5l-2.1-2.3c-.1-3.5 1.5-6.5 4.6-8.1Z" />
      <circle cx="10" cy="8" r="1.5" />
      <path d="m5.5 11.2-2 3.1 2.8-.5m8.2-2.6 2 3.1-2.8-.5M8.6 15.6 10 18l1.4-2.4" />
    </Svg>
  );
}

export function DoorIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5.2 17.2V4.3c0-.5.3-.8.8-.8h8c.5 0 .8.3.8.8v12.9M3.2 17.2h13.6" />
      <path d="M12 10.4h.01" strokeWidth="2" />
    </Svg>
  );
}

export function CoinIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <path d="M12.3 7.6c-.4-.7-1.2-1.1-2.3-1.1-1.3 0-2.2.7-2.2 1.7 0 2.2 4.4 1.1 4.4 3.3 0 1-.9 1.7-2.2 1.7-1.1 0-1.9-.4-2.3-1.2M10 4.9v1.6M10 13.6v1.5" />
    </Svg>
  );
}

export function PersonplusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="7" r="3" />
      <path d="M2.4 16.6c.4-3 2.7-4.6 5.6-4.6s5.2 1.6 5.6 4.6M15.6 6.4v5M13.1 8.9h5" />
    </Svg>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="4.2" y="9" width="11.6" height="8" rx="2" />
      <path d="M6.9 9V6.6a3.1 3.1 0 0 1 6.2 0V9" />
    </Svg>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.2 4.4h11.6a1.6 1.6 0 0 1 1.6 1.6v6.1a1.6 1.6 0 0 1-1.6 1.6H9.6L6 17v-3.3H4.2a1.6 1.6 0 0 1-1.6-1.6V6a1.6 1.6 0 0 1 1.6-1.6Z" />
    </Svg>
  );
}

export function ChartIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3.2 16.6h13.6M5.6 16.6v-5.2M10 16.6V6M14.4 16.6V8.4" />
    </Svg>
  );
}

export function LeafIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 16c0-7 4-11.5 12-12 .3 7.8-3.6 12-10.5 12ZM4 16l6-6" />
    </Svg>
  );
}

export function CompassIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <path d="m13 7-1.6 4.1L7 13l1.6-4.1Z" />
    </Svg>
  );
}

export function BoxIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 2.8 16.4 6v8L10 17.2 3.6 14V6ZM3.6 6 10 9.2 16.4 6M10 9.2v8" />
    </Svg>
  );
}

export function SparkIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 2.6v4M10 13.4v4M2.6 10h4M13.4 10h4M5 5l2.4 2.4M12.6 12.6 15 15M15 5l-2.4 2.4M7.4 12.6 5 15" />
    </Svg>
  );
}

export function FlagIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 17V3.5M5 4.5h9.2l-1.7 3.2 1.7 3.2H5" />
    </Svg>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 4.2c2.4-.8 4.4-.6 6 .8v11c-1.6-1.4-3.6-1.6-6-.8ZM16 4.2c-2.4-.8-4.4-.6-6 .8v11c1.6-1.4 3.6-1.6 6-.8Z" />
    </Svg>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.2" y="4.6" width="13.6" height="12.2" rx="2.2" />
      <path d="M3.2 8.6h13.6M7 2.8v3.2M13 2.8v3.2" />
    </Svg>
  );
}

export function KeyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="7" cy="12.6" r="3.6" />
      <path d="m9.6 10 6.6-6.6M13.6 6.2l2 2M11.6 8.2l1.6 1.6" />
    </Svg>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 2.8 16 5v4.8c0 3.6-2.5 6.2-6 7.4-3.5-1.2-6-3.8-6-7.4V5Z" />
      <path d="m7.4 10 1.8 1.8 3.4-3.6" />
    </Svg>
  );
}

export function BoltIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M11.2 2.6 4.8 11h4.4l-.6 6.4L15.2 9H10.8Z" />
    </Svg>
  );
}

export function TargetIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <circle cx="10" cy="10" r="3.8" />
      <path d="M10 10h.01" strokeWidth="2" />
    </Svg>
  );
}

export function LifebuoyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <circle cx="10" cy="10" r="3" />
      <path d="m4.9 4.9 2.9 2.9m4.4 4.4 2.9 2.9m0-10.2-2.9 2.9m-4.4 4.4-2.9 2.9" />
    </Svg>
  );
}

export function PaletteIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 2.8c-4 0-7.2 3-7.2 6.8 0 3.9 3.2 6.6 6.4 6.6 1.6 0 1.8-1.2 1-2.2-.8-1 0-2.3 1.4-2.3h2.2c1.8 0 3.4-.9 3.4-2.8C17.2 5.4 14 2.8 10 2.8Z" />
      <path d="M6.6 8.4h.01M9.8 6.2h.01M13 8.2h.01" strokeWidth="2" />
    </Svg>
  );
}

export function DatabaseIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <ellipse cx="10" cy="5.4" rx="6" ry="2.4" />
      <path d="M4 5.4v9.2c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4V5.4M4 10c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4" />
    </Svg>
  );
}

export function MailIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="2.8" y="4.6" width="14.4" height="10.8" rx="2.2" />
      <path d="m3.6 6 6.4 5 6.4-5" />
    </Svg>
  );
}

export function HeartIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 16.6S3 12.6 3 7.8A3.6 3.6 0 0 1 10 6.4a3.6 3.6 0 0 1 7 1.4c0 4.8-7 8.8-7 8.8Z" />
    </Svg>
  );
}

export function GlobeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="10" cy="10" r="7.2" />
      <path d="M2.8 10h14.4M10 2.8c2 2 3 4.4 3 7.2s-1 5.2-3 7.2c-2-2-3-4.4-3-7.2s1-5.2 3-7.2Z" />
    </Svg>
  );
}

export const ROOM_ICON_COMPONENTS = {
  rocket: RocketIcon,
  door: DoorIcon,
  coin: CoinIcon,
  personplus: PersonplusIcon,
  lock: LockIcon,
  chat: ChatIcon,
  chart: ChartIcon,
  leaf: LeafIcon,
  compass: CompassIcon,
  box: BoxIcon,
  spark: SparkIcon,
  flag: FlagIcon,
  book: BookIcon,
  calendar: CalendarIcon,
  key: KeyIcon,
  shield: ShieldIcon,
  bolt: BoltIcon,
  target: TargetIcon,
  lifebuoy: LifebuoyIcon,
  palette: PaletteIcon,
  database: DatabaseIcon,
  mail: MailIcon,
  heart: HeartIcon,
  globe: GlobeIcon,
} as const;

export type RoomIconName = keyof typeof ROOM_ICON_COMPONENTS;

/** Draw a room icon by name. An unknown name draws the box. */
export function RoomIcon({ name, ...props }: IconProps & { name: string }) {
  const C = (ROOM_ICON_COMPONENTS as Record<string, (p: IconProps) => ReactNode>)[name] ?? BoxIcon;
  // Render as an element, not a call: each icon is its own component (the React compiler caches per component).
  return <C {...props} />;
}
