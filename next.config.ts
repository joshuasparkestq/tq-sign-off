import type { NextConfig } from "next";

// Vercel gives each deployment its own address. Sign-in only works on the main address,
// because the GitHub OAuth app lists one redirect URI, so production sends every other host there.
const productionHost = process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : undefined;

const nextConfig: NextConfig = {
  async redirects() {
    if (!productionHost) return [];
    return [
      {
        source: "/:path*",
        missing: [{ type: "host", value: productionHost.replace(/\./g, "\\.") }],
        destination: `https://${productionHost}/:path*`,
        permanent: false,
      },
    ];
  },
  cacheComponents: true,
  partialPrefetching: true,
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
