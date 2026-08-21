import { NextResponse } from "next/server";
import { withApiErrors } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/session";

/**
 * The prompt ids the signed-in user has liked.
 *
 * WHY THIS EXISTS: the prompt detail page reads a user's like server-side,
 * but the listing pages that render PromptCard are statically cached
 * (`revalidate = 900`). Baking per-viewer state into them would make the
 * cache per-user, which defeats the point of caching the most-crawled URLs
 * on the site. So the cards render like-agnostic HTML and the viewer's own
 * state arrives client-side, in one request shared by every card on the page.
 *
 * Signed-out callers get an empty list rather than a 401 — no session is a
 * legitimate state here, not an error, and the hearts simply render empty.
 *
 * The route segment is static (`likes`), so it takes precedence over the
 * sibling `[id]` segment and never collides with /api/prompts/<id>/like.
 */
async function GETHandler() {
  const user = await getCurrentUser();
  if (!user?.id) return NextResponse.json({ ids: [] });

  const likes = await prisma.like.findMany({
    where: { userId: user.id },
    select: { promptId: true },
  });

  return NextResponse.json(
    { ids: likes.map((like) => like.promptId) },
    // Per-user and cheap to recompute; must never land in a shared cache.
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export const GET = withApiErrors(GETHandler);
