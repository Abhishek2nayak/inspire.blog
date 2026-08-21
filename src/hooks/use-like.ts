"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { describeApiError } from "@/lib/api-error";
import { queryKeys } from "./query-keys";

/**
 * Which prompts the viewer has liked.
 *
 * Every PromptCard on a page calls this, and they all share one key — so a
 * twelve-card grid makes exactly one request, not twelve. See the route's
 * comment for why this is client-side at all: the listing pages are
 * statically cached and cannot carry per-viewer state.
 *
 * Returns a Set rather than an array because the only question ever asked of
 * it is membership, once per card.
 */
export function useMyLikes(enabled = true) {
  return useQuery({
    enabled,
    queryKey: queryKeys.likes.mine,
    queryFn: async (): Promise<Set<string>> => {
      const res = await fetch("/api/prompts/likes");
      if (!res.ok) throw new Error(await describeApiError(res));
      const data = await res.json();
      return new Set<string>(data.ids ?? []);
    },
    // Liking is not something the viewer does in another tab mid-scroll, and
    // a refetch on every window focus would be a request per tab-switch.
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

/**
 * Toggle a prompt like. Mirrors use-bookmark.ts's useToggleBookmark shape —
 * see that file's comment for why this is wrapped in useMutation rather than
 * a bare fetch (isPending gates the button against a double-click race).
 */
export function useToggleLike() {
  return useMutation({
    mutationFn: async (promptId: string): Promise<{ liked: boolean; likeCount: number }> => {
      const res = await fetch(`/api/prompts/${promptId}/like`, { method: "POST" });
      if (!res.ok) throw new Error(await describeApiError(res));
      return res.json();
    },
  });
}
