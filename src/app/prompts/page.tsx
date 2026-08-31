import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { OUTPUT_TYPES } from "@/lib/prompts";
import { siteConfig, absoluteUrl } from "@/lib/site-config";
import PromptFilterBar from "@/components/prompt/PromptFilterBar";
import PromptResultsClient from "@/components/prompt/PromptResultsClient";
import { GridSkeleton } from "@/components/shared/Skeletons";
import { getAiModels } from "@/api/aimodels";
import { getCategories } from "@/api/categories";

/**
 * STATIC NOW, AND THAT IS THE WHOLE POINT.
 *
 * This page used to `await searchParams`, which classifies the route Dynamic —
 * so `revalidate` never took effect, nothing was ever cached, and every hit
 * re-queried and re-rendered sixty cards. It was 91% of the project's function
 * invocations and half its Fluid Active CPU.
 *
 * Nothing here reads a request now. The filters and the grid both read the URL
 * client-side (see PromptResultsClient), so this shell prerenders once, serves
 * from the CDN, and costs zero invocations no matter how many filter
 * permutations a crawler walks.
 *
 * KEEP IT THAT WAY: adding `await searchParams`, `cookies()`, `headers()` or
 * any other Dynamic API to this file silently reverts all of it. Confirm with
 * the `next build` route table — /prompts must show ○ (Static), not ƒ.
 *
 * The model and category lookups stay on the server because they are
 * unstable_cache'd and tagged: one DB read per revalidation window for the
 * whole site, and the filter bar ships in the initial HTML instead of popping
 * in. Both degrade to an empty option list rather than throwing — see
 * src/api/aimodels.ts.
 */
export const revalidate = 600;

export const metadata: Metadata = {
  title: "Free AI Prompt Library",
  description:
    "Free, copy-paste AI prompts for YouTube thumbnails, Instagram posts, reels and banners — ready to paste into ChatGPT, Gemini or Midjourney.",
  // Every filtered variant canonicalises back here. robots.ts additionally
  // stops crawlers walking the filter permutations in the first place.
  alternates: { canonical: absoluteUrl("/prompts") },
};

export default async function PromptsPage() {
  const [models, categories] = await Promise.all([getAiModels(), getCategories()]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `AI prompt library | ${siteConfig.name}`,
    url: absoluteUrl("/prompts"),
    inLanguage: siteConfig.lang,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="grain border-b-2 border-ink bg-paper-warm">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            Prompt library
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Copy-paste prompts for the things creators actually make. Every one lists the model
            and settings it was written for.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            {OUTPUT_TYPES.slice(0, 6).map((o) => (
              <Link
                key={o.slug}
                href={`/prompts/for/${o.slug}`}
                className="rounded-sm border-2 border-ink bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-lime"
              >
                {o.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-8">
        {/* Both children call useSearchParams, which a statically rendered
            route requires be inside a Suspense boundary — without it Next
            opts the entire page out of static rendering, undoing the fix. */}
        <Suspense fallback={<div className="h-40" />}>
          <PromptFilterBar
            models={models.map((m) => ({ value: m.slug, label: m.name }))}
            categories={categories.map((c) => ({ value: c.slug, label: c.name }))}
          />
        </Suspense>

        <Suspense
          fallback={
            <div className="mt-10">
              <GridSkeleton count={6} />
            </div>
          }
        >
          <PromptResultsClient />
        </Suspense>
      </div>
    </>
  );
}
