import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tests run a second dev server (sign-up gate) beside the first; it needs its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactCompiler: true,
  // Rooms packages ship TypeScript source; Next compiles it.
  transpilePackages: ["@rooms/engine", "@rooms/core"],
};

export default nextConfig;
