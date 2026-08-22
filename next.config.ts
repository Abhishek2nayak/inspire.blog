import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  images: {
    /**
     * Cloudflare Workers has no Next image optimizer, so resizing is delegated
     * to Cloudinary at the CDN edge instead. See src/lib/cloudinary-image-loader.ts
     * for why that is a cost decision as much as a compatibility one.
     */
    loader: "custom",
    loaderFile: "./src/lib/cloudinary-image-loader.ts",

    // Retained for documentation and for `next dev` without the custom loader.
    // Scoped deliberately. A wildcard hostname turns the Next image optimizer
    // into an open proxy that anyone can point at any URL.
    remotePatterns: [
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" }, // Google avatars
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "api.dicebear.com" },
      { protocol: "http", hostname: "localhost" },
      
    ],
  },

  /**
   * `.prisma/client` and `pg` join the list because OpenNext has to hand the
   * generated client and the Postgres driver to workerd unbundled — bundling
   * them breaks the driver adapter's runtime resolution.
   */
  serverExternalPackages: ["@prisma/client", ".prisma/client", "pg", "cloudinary"],

  /**
   * Cap build parallelism.
   *
   * Static generation forks one worker per CPU (11 here), each opening its own
   * Prisma connection pool. Against a scale-to-zero Neon instance that
   * thundering herd exhausts the connection limit and prerendering fails with
   * "Can't reach database server" — intermittently, which is worse than
   * failing consistently. Two workers builds slightly slower and reliably.
   */
  experimental: {
    cpus: 2,
  },

  /**
   * Permanent redirects for URLs removed in the Makeframe rebuild, so the old
   * paths drain out of Google's index instead of returning 404s.
   */
  async redirects() {
    return [
      { source: "/feed", destination: "/", permanent: true },
      { source: "/series", destination: "/tutorials", permanent: true },
      { source: "/series/:slug", destination: "/tutorials", permanent: true },
      { source: "/authors", destination: "/about", permanent: true },
      { source: "/profile", destination: "/", permanent: true },
      { source: "/profile/:path*", destination: "/", permanent: true },
      { source: "/bookmarks", destination: "/saved", permanent: true },
      { source: "/notifications", destination: "/", permanent: true },
      { source: "/onboarding", destination: "/", permanent: true },
    ];
  },
};

export default nextConfig;

/**
 * Makes the Cloudflare bindings (HYPERDRIVE, R2, D1) available during
 * `next dev`, reading them from wrangler.jsonc and .dev.vars. Without this
 * getCloudflareContext() throws in dev and every query falls back to
 * DATABASE_URL, which hides Hyperdrive problems until deploy.
 *
 * Guarded to development on purpose. Unguarded it also runs during
 * `next build`, where it tries to stand up a local Hyperdrive emulator and
 * fails the build outright — a production build has no business touching dev
 * bindings, and the real ones are injected by workerd at runtime.
 */
if (process.env.NODE_ENV === "development") {
  void initOpenNextCloudflareForDev();
}
