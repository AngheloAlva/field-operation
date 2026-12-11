import type { NextConfig } from "next";
import { patrolRedirects } from "./src/lib/features";

const nextConfig: NextConfig = {
  // Hidden patrol routes land on the line view while the switch is off.
  async redirects() {
    return patrolRedirects();
  },
};

export default nextConfig;
