import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Rooms packages ship TypeScript source; Next compiles it.
  transpilePackages: ["@rooms/engine"],
};

export default nextConfig;
