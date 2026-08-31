"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { describeApiError } from "@/lib/api-error";
import { queryKeys } from "./query-keys";
import type { PromptFilters } from "@/lib/prompt-filters";
import type { PromptCardDTO } from "@/lib/prompt-card";

type PromptPage = { items: PromptCardDTO[]; nextPage: number | null };

/**
 * The public prompt grid, paginated.
 *
 * React Query owns the caching, the in-flight dedupe and the page list, which
 * is why the grid moved to the client at all: going back to a filter you had
 * already scrolled through restores every loaded page instantly and costs
 * nothing, where the old server-rendered version re-queried and re-rendered
 * the whole grid on every filter click.
 *
 * `staleTime` is well above the provider default. A prompt library changes a
 * few times a day, so refetching a filter the viewer returns to within the
 * session is pure waste — and the endpoint behind this is CDN-cached for five
 * minutes anyway, so a refetch would usually just re-read the same bytes.
 */
export function useInfinitePrompts(filters: PromptFilters) {
  return useInfiniteQuery({
    queryKey: queryKeys.prompts.list(filters),
    initialPageParam: 0,
    queryFn: async ({ pageParam, signal }): Promise<PromptPage> => {
      const params = new URLSearchParams();
      for (const [key, value] of Object.entries(filters)) {
        if (value) params.set(key, value);
      }
      params.set("page", String(pageParam));

      // `signal` matters here: changing filters mid-fetch aborts the old
      // request instead of letting it land and overwrite the new results.
      const res = await fetch(`/api/prompts?${params}`, { signal });
      if (!res.ok) throw new Error(await describeApiError(res));
      return res.json();
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    staleTime: 5 * 60_000,
  });
}
