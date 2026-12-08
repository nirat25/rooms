import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tests run a second dev server (sign-up gate) beside the first; it needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactCompiler: true,
  // Rooms packages ship TypeScript source; Next compiles it.
  transpilePackages: ["@rooms/engine", "@rooms/core", "@rooms/store", "@rooms/mcp"],
  async rewrites() {
    return [
      // The read link serves Markdown for ?format=md (a route handler cannot share a segment with a page).
      { source: "/r/:token", has: [{ type: "query", key: "format", value: "md" }], destination: "/r/:token/md" },
    ];
  },
  async headers() {
    return [{ source: "/r/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }, { key: "Referrer-Policy", value: "no-referrer" }] }];
  },
};

export default nextConfig;
