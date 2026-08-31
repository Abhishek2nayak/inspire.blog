import { Prisma } from "@prisma/client";
import { PUBLISHED } from "./queries";
import { getOutputType } from "./prompts";
import type { PromptFilters } from "./prompt-filters";

/**
 * SERVER ONLY. The Prisma half of ./prompt-filters.ts.
 *
 * Kept apart because that module is imported by client components; see the
 * note at the top of it. Importing this from anything with "use client" will
 * bundle PrismaClient for the browser.
 */

export function promptWhere(filters: PromptFilters): Prisma.PromptWhereInput {
  const output = filters.output ? getOutputType(filters.output) : undefined;

  return {
    ...PUBLISHED,
    ...(output ? { outputType: output.value } : {}),
    ...(filters.model ? { model: { slug: filters.model } } : {}),
    ...(filters.category ? { category: { slug: filters.category } } : {}),
    ...(filters.difficulty
      ? { difficulty: filters.difficulty as Prisma.EnumDifficultyFilter["equals"] }
      : {}),
    ...(filters.price === "free" ? { priceCents: 0 } : {}),
    ...(filters.price === "paid" ? { priceCents: { gt: 0 } } : {}),
  };
}

export function promptOrderBy(
  filters: PromptFilters,
): Prisma.PromptOrderByWithRelationInput {
  if (filters.sort === "popular") return { copies: "desc" };
  if (filters.sort === "bestselling") return { sales: "desc" };
  return { publishedAt: "desc" };
}
