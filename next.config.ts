import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Für das schlanke Docker-Image: Next legt den Server samt nötiger
  // node_modules unter .next/standalone ab.
  output: "standalone",
};

export default nextConfig;
