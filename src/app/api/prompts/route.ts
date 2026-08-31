import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { promptCardSelect, JOIN } from "@/lib/queries";
import { toPromptCardDTO } from "@/lib/prompt-card";
import {
  PROMPTS_PAGE_SIZE,
  PROMPTS_MAX_PAGE,
  parsePromptFilters,
  parsePage,
} from "@/lib/prompt-filters";
import { promptWhere, promptOrderBy } from "@/lib/prompt-query";

/**
 * One page of the public prompt grid.
 *
 * WHY THIS ROUTE EXISTS: /prompts used to read `searchParams` on the server,
 * which made the whole route Dynamic — every request re-rendered twenty-plus
 * cards through React with nothing cached, and it was 91% of the project's
 * function invocations and half its Fluid Active CPU. Moving the grid behind
 * this endpoint lets the page shell go fully static (CDN, zero invocations)
 * and turns the expensive part into a small JSON response that the CDN can
 * also cache, shared across every visitor asking for the same filters.
 *
 * Deliberately NOT wrapped in withApiErrors: that helper echoes Prisma's
 * error text on the assumption every caller is an authenticated admin. This
 * route is public, so failures return a generic message and the detail goes
 * to the platform log instead.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const filters = parsePromptFilters(params);
  const page = parsePage(params.get("page"));

  try {
    const rows = await prisma.prompt.findMany({
      ...JOIN,
      where: promptWhere(filters),
      select: promptCardSelect,
      orderBy: promptOrderBy(filters),
      skip: page * PROMPTS_PAGE_SIZE,
      // One extra row is the cheapest possible "is there more?" — it avoids a
      // second COUNT(*) over the same filtered set on every scroll tick.
      take: PROMPTS_PAGE_SIZE + 1,
    });

    const hasMore = rows.length > PROMPTS_PAGE_SIZE && page < PROMPTS_MAX_PAGE;
    const items = rows.slice(0, PROMPTS_PAGE_SIZE).map(toPromptCardDTO);

    return NextResponse.json(
      { items, nextPage: hasMore ? page + 1 : null },
      {
        headers: {
          /**
           * Public and identical for every visitor — the DTO carries no
           * per-user state (the viewer's likes arrive separately from
           * /api/prompts/likes). So the CDN can serve this to everyone.
           *
           * s-maxage=300 with a long SWR window means a burst of crawler
           * traffic on the same filter costs one invocation, not hundreds,
           * and a revalidation never makes a real visitor wait.
           */
          "Cache-Control":
            "public, s-maxage=300, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    console.error("[api/prompts] query failed:", error);
    return NextResponse.json(
      { error: "Couldn't load prompts right now." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
