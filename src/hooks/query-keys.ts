/**
 * Central query-key vocabulary.
 *
 * Keys live here rather than inline at each call site because the whole
 * benefit of the cache depends on two components asking for the same data with
 * the *identical* key. /dashboard/posts and /dashboard/analytics both read the
 * admin's own articles; written by hand they drifted into two keys and two
 * fetches of the same rows. Sharing `articles.mine()` makes the second page
 * free.
 *
 * Keys are hierarchical, so a prefix invalidates everything beneath it:
 *   invalidateQueries({ queryKey: queryKeys.articles.all })
 * clears both the list and every cached detail.
 */
export const queryKeys = {
  articles: {
    all: ["articles"] as const,
    /**
     * Note `includeDrafts` is part of the key: the drafts and published-only
     * responses are genuinely different result sets, and collapsing them into
     * one key would show drafts on the analytics page.
     */
    mine: (includeDrafts: boolean) => ["articles", "mine", { includeDrafts }] as const,
    detail: (id: string) => ["articles", "detail", id] as const,
  },
  prompts: {
    all: ["prompts"] as const,
    /**
     * The public grid, keyed by its filters. React Query hashes object keys
     * deterministically, so two components asking for the same filters share
     * one cache entry — and going back to a filter you already scrolled
     * restores every loaded page without refetching.
     */
    list: (filters: Record<string, string | undefined>) =>
      ["prompts", "list", filters] as const,
  },
  likes: {
    all: ["likes"] as const,
    /** The viewer's own liked prompt ids — shared by every card on a page. */
    mine: ["likes", "mine"] as const,
  },
  profile: ["profile"] as const,
} as const;
