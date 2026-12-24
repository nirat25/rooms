import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tests run a second dev server (sign-up gate) beside the first; it needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactCompiler: true,
  // Browser tests only: keep compiled routes, because the dev server reloads open pages when it compiles one again.
  ...(process.env.ROOMS_KEEP_ROUTES ? { onDemandEntries: { maxInactiveAge: 3_600_000, pagesBufferLength: 100 } } : {}),
  // Rooms packages ship TypeScript source; Next compiles it.
  transpilePackages: ["@rooms/engine", "@rooms/core", "@rooms/store", "@rooms/mcp"],
  async rewrites() {
    return [
      // The read link serves Markdown for ?format=md (a route handler cannot share a segment with a page).
      { source: "/r/:token", has: [{ type: "query", key: "format", value: "md" }], destination: "/r/:token/md" },
    ];
  },
  async headers() {
    return [
      { source: "/r/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }, { key: "Referrer-Policy", value: "no-referrer" }] },
      // The OAuth consent page must never load inside another site's frame (clickjacking of Allow).
      {
        source: "/oauth/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          // No "no-referrer" here: it makes browsers send Origin: null, and the consent post needs its Origin.
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;
