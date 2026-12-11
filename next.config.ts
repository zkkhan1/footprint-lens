import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(import.meta.dirname),
  serverExternalPackages: [
    "libphonenumber-geo-carrier",
    "@philotheephilix/phone-number-circle-locator",
  ],
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "www.gravatar.com" },
      { protocol: "https", hostname: "secure.gravatar.com" },
      { protocol: "https", hostname: "cdn.bsky.app" },
    ],
  },
};

export default nextConfig;
