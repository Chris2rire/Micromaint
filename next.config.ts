import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Image autonome pour l'installation locale (Docker / service) : node .next/standalone/server.js
  output: "standalone",
  experimental: {
    // Les fichiers d'import (Excel) passent par une action serveur : 20 Mo au maximum.
    serverActions: { bodySizeLimit: "20mb" },
  },
};

export default nextConfig;
