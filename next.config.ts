import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js logo badge in the corner during development (errors still show).
  devIndicators: false,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // Keep pages you've visited in the browser for 5 minutes, so going back to the feed or a paper
    // shows at once instead of loading again. Anything you change (star, status, notes, interests)
    // still updates right away: those actions refresh the pages.
    staleTimes: { dynamic: 300 },
  },
  // Security headers on every page. frame-ancestors / X-Frame-Options: other sites can't embed Winnow
  // in a frame (clickjacking). nosniff: files are only treated as the type they're served as.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
