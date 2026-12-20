import type { NextConfig } from "next";

// read by `next build` and stored in the build output, changing it later needs a new build
const apiOrigin = process.env.API_ORIGIN ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  output: "standalone",
  devIndicators: false,
  /** Forwards /backend/* to the Express API, so the browser only talks to Next.js. */
  async rewrites() {
    return [
      // keeps the trailing slash, the API docs need it for their relative asset links
      { source: "/backend/:path*/", destination: `${apiOrigin}/backend/:path*/` },
      { source: "/backend/:path*", destination: `${apiOrigin}/backend/:path*` },
    ]
  },
  // Next.js would remove the slash from /backend/docs/ and Express would add it again, in an endless loop
  skipTrailingSlashRedirect: true,
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
