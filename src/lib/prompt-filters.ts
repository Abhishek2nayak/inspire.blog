import { getOutputType } from "./prompts";

/**
 * CLIENT-SAFE. PromptFilterBar and PromptResultsClient both import from here,
 * so this module must never pull in Prisma or ./queries — a top-level
 * `@prisma/client` import anywhere in a client component's graph gets bundled
 * for the browser and throws on construction. The Prisma `where`/`orderBy`
 * builders live in ./prompt-query.ts, which only the API route imports.
 */

/** One page of the /prompts grid. */
export const PROMPTS_PAGE_SIZE = 20;

/**
 * How deep the infinite scroll is allowed to go.
 *
 * Offset pagination gets linearly more expensive with depth, and a crawler
 * that follows `page=` forever would walk the whole table one 20-row scan at
 * a time. Nobody scrolls past a thousand prompts; a bot happily would.
 */
export const PROMPTS_MAX_PAGE = 49;

export type PromptFilters = {
  output?: string;
  model?: string;
  category?: string;
  difficulty?: string;
  price?: string;
  sort?: string;
};

const DIFFICULTIES = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
const SORTS = ["newest", "popular", "bestselling"] as const;
const PRICES = ["free", "paid"] as const;

/** Slugs are user-supplied but structurally constrained. */
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

function slug(value: string | null): string | undefined {
  return value && SLUG.test(value) ? value : undefined;
}

function oneOf<T extends readonly string[]>(
  value: string | null,
  allowed: T,
): T[number] | undefined {
  return value && (allowed as readonly string[]).includes(value)
    ? (value as T[number])
    : undefined;
}

/**
 * Read filters off a query string, dropping anything unrecognised.
 *
 * NORMALISING IS NOT COSMETIC HERE. These filters become part of a CDN cache
 * key, and every distinct key is a cache miss and therefore a function
 * invocation. Left unnormalised, `?sort=NEWEST`, `?sort=lol` and `?sort=` are
 * three separate keys that all render the identical page. Dropping unknown
 * values collapses the entire junk space onto one entry.
 */
export function parsePromptFilters(params: URLSearchParams): PromptFilters {
  const filters: PromptFilters = {
    // Only real output slugs survive — the value is looked up, not trusted.
    output: getOutputType(params.get("output") ?? "")?.slug,
    model: slug(params.get("model")),
    category: slug(params.get("category")),
    difficulty: oneOf(params.get("difficulty"), DIFFICULTIES),
    price: oneOf(params.get("price"), PRICES),
    sort: oneOf(params.get("sort"), SORTS),
  };

  // Strip undefined so the object serialises to a stable React Query key.
  return Object.fromEntries(
    Object.entries(filters).filter(([, v]) => v !== undefined),
  ) as PromptFilters;
}

/** Clamp `page` into range. Anything unparseable is page 0. */
export function parsePage(raw: string | null): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.min(PROMPTS_MAX_PAGE, Math.max(0, Math.floor(n)));
}

/** How many filters the "Clear N filters" control should report. */
export function countActiveFilters(filters: PromptFilters): number {
  return Object.entries(filters).filter(([k, v]) => k !== "sort" && Boolean(v))
    .length;
}
