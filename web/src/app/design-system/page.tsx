import { notFound } from "next/navigation";
import { Gallery } from "./Gallery";

export const metadata = { title: "Design system · Rooms", robots: { index: false, follow: false } };

// The gallery is a developer page. It answers 404 in production unless ROOMS_DESIGN_SYSTEM=1 is set.
export const dynamic = "force-dynamic";

export default function DesignSystemPage() {
  if (process.env.NODE_ENV === "production" && process.env.ROOMS_DESIGN_SYSTEM !== "1") notFound();
  return <Gallery />;
}
