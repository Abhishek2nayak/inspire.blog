"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { parsePromptFilters } from "@/lib/prompt-filters";
import { useInfinitePrompts } from "@/hooks/use-prompts";
import { GridSkeleton } from "@/components/shared/Skeletons";
import PromptCard from "./PromptCard";

/**
 * The results grid.
 *
 * Client-rendered and paginated, replacing the server component that used to
 * query and render sixty cards on every request. That render was the single
 * largest consumer of Fluid Active CPU on the site, and none of it was
 * cacheable because reading `searchParams` on the server made the whole
 * /prompts route Dynamic.
 *
 * Now the page shell is static, the filters live in the URL and are read here
 * with useSearchParams, and the rows come from a CDN-cached JSON endpoint.
 *
 * SEO NOTE: these cards are no longer in the server-rendered HTML, so this
 * page no longer contributes internal links to /prompts/[slug]. That is
 * covered by sitemap.ts (which lists every prompt) and by the
 * /prompts/for/[output] pillar pages, which still render cards server-side.
 * Keep at least one of those two server-rendered, or prompt detail pages lose
 * their crawl path entirely.
 */
export default function PromptResultsClient() {
  const searchParams = useSearchParams();

  // Re-parsed only when the query string actually changes. The parse also
  // normalises, so `?sort=garbage` and no sort produce the same cache key
  // rather than two.
  const filters = useMemo(
    () => parsePromptFilters(new URLSearchParams(searchParams.toString())),
    [searchParams],
  );

  const {
    data,
    error,
    isPending,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfinitePrompts(filters);

  const sentinel = useRef<HTMLDivElement>(null);

  /* Load the next page when the sentinel comes into view. rootMargin fires it
     600px early so the next rows are usually already there by the time the
     viewer reaches the bottom, rather than showing a spinner every screen. */
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        // isFetchingNextPage is checked inside the callback rather than in the
        // dependency list, so the observer isn't torn down and rebuilt on
        // every fetch.
        if (entries[0]?.isIntersecting) fetchNextPage();
      },
      { rootMargin: "600px 0px" },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, fetchNextPage]);

  const prompts = useMemo(
    () => data?.pages.flatMap((page) => page.items) ?? [],
    [data],
  );

  if (isPending) {
    return (
      <div className="mt-10">
        <GridSkeleton count={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mt-8 rounded-md border-2 border-dashed border-rule-strong p-12 text-center">
        <p className="font-display text-lg font-bold text-foreground">
          Couldn&apos;t load prompts
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-4 rounded-sm border-2 border-ink bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-lime"
        >
          Try again
        </button>
      </div>
    );
  }

  if (prompts.length === 0) {
    return (
      <div className="mt-8 rounded-md border-2 border-dashed border-rule-strong p-12 text-center">
        <p className="font-display text-lg font-bold text-foreground">
          Nothing matches those filters
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Try removing one, or{" "}
          <Link href="/prompts" className="text-link hover:underline">
            browse everything
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <>
      <p className="mt-6 text-sm text-muted-foreground">
        {prompts.length} prompt{prompts.length === 1 ? "" : "s"}
        {hasNextPage && "+"}
      </p>
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {prompts.map((prompt) => (
          <PromptCard key={prompt.id} prompt={prompt} featured={prompt.featured} />
        ))}
      </div>

      {/* Zero-height and always rendered while more pages exist, so the
          observer has something stable to watch. */}
      {hasNextPage && <div ref={sentinel} aria-hidden className="h-px" />}

      {isFetchingNextPage && (
        <div className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading more…
        </div>
      )}

      {/* A manual fallback for anyone whose IntersectionObserver never fires —
          reduced-motion setups, odd embeddings, and keyboard users who tab
          past the grid rather than scrolling it. */}
      {hasNextPage && !isFetchingNextPage && (
        <div className="mt-8 flex justify-center">
          <button
            type="button"
            onClick={() => fetchNextPage()}
            className="rounded-sm border-2 border-ink bg-card px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:bg-lime"
          >
            Load more
          </button>
        </div>
      )}
    </>
  );
}
