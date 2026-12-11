import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Release marker for the service worker cache name (AUDIT P1-11), fixed at build time.
  env: { NEXT_PUBLIC_BAARA_BUILD: process.env.NEXT_PUBLIC_BAARA_BUILD || Date.now().toString(36) },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      ],
    }];
  },
};

export default nextConfig;
