import { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site-config";

/**
 * Private or pointless to crawl.
 *
 * /go/ is the affiliate redirector — no reason to crawl it or pass equity
 * through it. /saved is per-user. /api/ and the admin surfaces are private.
 */
const PRIVATE_PATHS = [
  "/editor/",
  "/dashboard/",
  "/settings",
  "/api/",
  "/go/",
  "/saved",
];

/**
 * Query-string variants of the listing pages.
 *
 * These filters compose into a combinatorial URL space and crawlers were
 * walking it: 1.8K hits on /prompts in twelve hours against 36 on the
 * homepage. Every distinct query string is its own cache entry, so each was a
 * miss and a full server render.
 *
 * SCOPED TO THESE PATHS ON PURPOSE. A blanket `/*?*sort=` style rule would
 * also have matched /api/prompts?page=..., which is the endpoint that renders
 * the grid — see the Allow rule below for why that would be self-defeating.
 *
 * `?` is a literal here, so `/prompts?*` matches only a query string on
 * /prompts itself. /prompts/for/[output] and /prompts/[slug] are path-based
 * and stay fully crawlable — the pillar pages are the surface we actually
 * want ranking for these queries.
 */
const FILTERED_LISTINGS = ["/prompts?*", "/tools?*", "/search?*"];

const DISALLOW = [...PRIVATE_PATHS, ...FILTERED_LISTINGS];

/**
 * The one /api/ path crawlers must reach.
 *
 * The /prompts grid renders client-side from this endpoint. Google executes
 * the JavaScript but still obeys robots.txt for the fetch it triggers — so
 * leaving this under the blanket `Disallow: /api/` would make /prompts render
 * an empty grid for Googlebot and index a page with no prompts on it.
 *
 * Allowing it is cheap: the endpoint is CDN-cached (s-maxage=300), so crawler
 * traffic is served from the edge rather than invoking a function.
 *
 * Precedence works because Google resolves conflicts by longest match —
 * "/api/prompts" is more specific than "/api/", so the Allow wins.
 */
const ALLOW = ["/", "/api/prompts"];

export default function robots(): MetadataRoute.Robots {
  return {
    /**
     * EVERY GROUP REPEATS THE FULL RULE SET, AND IT HAS TO.
     *
     * robots.txt has no inheritance: a crawler obeys the single most specific
     * user-agent group that matches it and ignores all the others. The named
     * Googlebot and ClaudeBot groups previously carried only `Allow: /`, which
     * meant the two crawlers that matter here were exempt from every disallow
     * in the `*` group. Naming a bot at all only makes sense if its group is
     * complete.
     */
    rules: [
      { userAgent: "*", allow: ALLOW, disallow: DISALLOW },
      { userAgent: "Googlebot", allow: ALLOW, disallow: DISALLOW },
      { userAgent: "ClaudeBot", allow: ALLOW, disallow: DISALLOW },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
