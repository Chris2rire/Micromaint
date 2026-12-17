import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image autonome pour l'installation locale (Docker / service) : node .next/standalone/server.js
  output: "standalone",
};

export default nextConfig;
