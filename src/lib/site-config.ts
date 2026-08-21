/**
 * brand configuration for Makeframe. This is the single source of truth for the
 * site's name, tagline, social handles, and other brand-related metadata.
 */
export const siteConfig = {
  name: "Makeframe",
  // Drives the default <title> ("Makeframe — {tagline}") sitewide, so this is
  // the single highest-leverage SEO string in the codebase — kept ≤48 chars
  // to hold the full title under Google's ~60-char truncation point.
  tagline: "Free AI Image & Video Prompts, Ready to Paste",
  // Drives the default <meta description>, OG/Twitter description, and the
  // RSS feed description sitewide — kept in the 150-160 char sweet spot.
  description:
    "Free, copy-paste AI prompts for YouTube thumbnails, Instagram posts, reels and banners — built for ChatGPT, Gemini and Midjourney, plus honest tool reviews.",


  url: (process.env.NEXT_PUBLIC_APP_URL || "https://makeframe.online").replace(/\/$/, ""),

  locale: "en_US",
  lang: "en-US",

  /**
   * Social handles/URLs. Empty strings mean "no account yet" — the footer and
   * JSON-LD both skip empty entries rather than linking somewhere broken.
   *
   * x/instagram/youtube are bare handles (templated via activeSocials()'s
   * `base` map below). pinterest is stored as a full URL instead — it's a
   * pin.it share link, not a `pinterest.com/<username>` profile, so there's
   * no handle to template against.
   */
  social: {
    x: "",
    instagram: "makeframeofficial",
    youtube: "",
    pinterest: "https://pin.it/3Shwl0JUX",
  },

  /**
   * JSON-LD `sameAs` — now populated now that real accounts exist. Kept as a
   * plain list (not derived from `social` above) to avoid a self-referencing
   * getter inside this `as const` object; update both when accounts change.
   */
  socialUrls: [
    "https://instagram.com/makeframeofficial",
    "https://pin.it/3Shwl0JUX",
  ] as string[],

  /**
   * Paid listings are hidden until checkout actually works. Without this a
   * seller could price a prompt that no one can buy — the purchase endpoint
   * returns 501 — which is a dead end for both sides. Flip to "true" once
   * Stripe is wired.
   */
  paidPromptsEnabled: process.env.NEXT_PUBLIC_PAID_PROMPTS === "true",

  contactPath: "/contact",

  /**
   * Contact addresses shown on /contact, /terms and /privacy.
   *
   * Pointed at the one real, working mailbox rather than the unverified
   * makeframe.online addresses — a live Gmail inbox beats three addresses
   * that may not exist yet. Split legal/privacy out once those actually need
   * to go somewhere different.
   */
  emails: {
    general: "makeframeoffical@gmail.com",
    legal: "makeframeoffical@gmail.com",
    privacy: "makeframeoffical@gmail.com",
  },
  /**
   * Search Console verification token. Tokens are issued PER PROPERTY, so the
   * one from the pre-rebrand domain does not verify this one — get a fresh
   * token from Search Console for makeframe.online and set it in the env.
   * Empty means no meta tag is emitted at all, which is better than a stale
   * token that silently never verifies.
   */
  googleSiteVerification: process.env.NEXT_PUBLIC_GOOGLE_VERIFICATION || "",
  foundingYear: "2026",

  /**
   * Search-demand-driven, not just descriptive. Two updates worth noting for
   * future edits:
   *
   * - "Generator"-phrased terms ("AI prompt generator", "AI image prompt
   *   generator") were added alongside the existing "prompts"-phrased ones —
   *   trend data showed the generator phrasing carries meaningfully higher
   *   search volume, and competitors ranking for it frame the same static
   *   prompt library as an interactive "generator."
   * - Per-model terms (Nano Banana, ChatGPT Image, Higgsfield) were added to
   *   match the /models/[slug] pillar pages that already exist for them —
   *   this list previously lagged behind what the site actually built.
   */
  keywords: [
    "AI prompts",
    "free AI prompts",
    "free prompts",
    "AI prompt generator",
    "free AI prompt generator",
    "AI image prompt generator",
    "ChatGPT prompts",
    "ChatGPT Image prompts",
    "Gemini AI prompts",
    "Nano Banana prompts",
    "Midjourney prompts",
    "Higgsfield prompts",
    "Sora prompts",
    "AI image prompts",
    "free image prompts",
    "AI video prompts",
    "AI ad prompt generator",
    "YouTube thumbnail prompts",
    "Instagram post ideas AI",
    "AI reel prompts",
    "AI banner generator",
    "AI tools for creators",
    "AI content creation",
    "prompt library",
  ],
} as const;

/** Build an absolute URL from a site-relative path. */
export function absoluteUrl(path = "/"): string {
  return new URL(path, siteConfig.url).toString();
}

/**
 * Social handles that are actually populated, as `{ key, handle, url }`.
 *
 * Most platforms store a bare handle here and get templated against `base`.
 * Pinterest is the exception — its stored value is already a full pin.it
 * share URL, not a `pinterest.com/<username>` profile, so it passes through
 * unchanged instead of being templated.
 */
export function activeSocials() {
  const base: Partial<Record<keyof typeof siteConfig.social, string>> = {
    x: "https://x.com/",
    instagram: "https://instagram.com/",
    youtube: "https://youtube.com/@",
  };
  return (Object.keys(siteConfig.social) as (keyof typeof siteConfig.social)[])
    .filter((k) => siteConfig.social[k].length > 0)
    .map((k) => {
      const raw = siteConfig.social[k];
      if (!base[k]) return { key: k, handle: raw, url: raw };
      const handle = raw.replace(/^@/, "");
      return { key: k, handle, url: `${base[k]}${handle}` };
    });
}
