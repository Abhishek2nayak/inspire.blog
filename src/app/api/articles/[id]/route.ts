import { NextResponse, after } from "next/server";
import { withApiErrors } from "@/lib/api-handler";
import { prisma } from "@/lib/prisma";
import { revalidateArticles } from "@/api/revalidate";
import { getCurrentAdmin } from "@/lib/session";
import { calculateReadTime, generateSlug, getExcerpt } from "@/lib/utils";
import { sanitizeHtml } from "@/lib/sanitize";
import { upsertTags } from "@/lib/tags";

/** GET a single article. Drafts are visible to admins only. */
async function GETHandler(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const article = await prisma.article.findUnique({
    where: { id },
    include: { tags: { include: { tag: true } }, steps: { orderBy: { order: "asc" } } },
  });

  if (!article) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (article.status !== "PUBLISHED") {
    const admin = await getCurrentAdmin();
    if (!admin) return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(article);
}

/**
 * PATCH — update or publish. Admin only.
 *
 * WHY THIS READS THE WAY IT DOES: saving a draft was slow, and it was slow for
 * latency reasons rather than CPU ones. The old version issued ten-plus
 * sequential round trips (one per tag, plus a full-row read, plus the tag
 * rewrite, plus the update) and then blocked the response on five
 * revalidatePath calls. Each fix below targets one of those.
 */
async function PATCHHandler(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Narrow select. This used to be a bare findUnique, which pulled every
  // column — including the full `content` blob of the article being saved —
  // purely to check that the row exists and read its status and slug.
  // `tags` comes along so the rewrite below can be skipped when nothing moved.
  const existing = await prisma.article.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      status: true,
      tags: { select: { tagId: true } },
    },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const content =
    body.content !== undefined ? sanitizeHtml(String(body.content)) : undefined;

  const status = body.status ? String(body.status) : undefined;
  const publishing = status === "PUBLISHED" && existing.status !== "PUBLISHED";

  /* The tag rewrite and the slug uniqueness check are independent of each
     other, so they run concurrently instead of one after the other. */
  const [, slug] = await Promise.all([
    syncTags(id, existing.tags.map((t) => t.tagId), body.tags),
    resolveSlug(body.slug, existing.slug),
  ]);

  const article = await prisma.article.update({
    where: { id },
    data: {
      ...(body.title !== undefined ? { title: String(body.title) } : {}),
      ...(slug ? { slug } : {}),
      ...(content !== undefined
        ? { content, readTime: calculateReadTime(content), excerpt: getExcerpt(content) }
        : {}),
      ...(body.subtitle !== undefined ? { subtitle: String(body.subtitle) } : {}),
      ...(body.excerpt !== undefined ? { excerpt: String(body.excerpt) } : {}),
      ...(body.coverImage !== undefined ? { coverImage: String(body.coverImage) } : {}),
      ...(body.metaTitle !== undefined ? { metaTitle: String(body.metaTitle) } : {}),
      ...(body.metaDesc !== undefined ? { metaDesc: String(body.metaDesc) } : {}),
      ...(body.kind !== undefined
        ? { kind: String(body.kind) as "TUTORIAL" | "GUIDE" | "COMPARISON" | "ROUNDUP" | "NEWS" }
        : {}),
      ...(status
        ? { status: status as "DRAFT" | "REVIEW" | "PUBLISHED" | "ARCHIVED" }
        : {}),
      // Stamp publishedAt on the first publish only, so re-publishing an edit
      // doesn't reorder the feed or reset the canonical publication date.
      ...(publishing ? { publishedAt: new Date() } : {}),
    },
  });

  /**
   * ONLY WHEN THE PUBLIC SITE ACTUALLY CHANGED, AND NEVER ON THE HOT PATH.
   *
   * revalidateArticles() purges /, /tutorials, every /category/[slug], every
   * /tag/[slug] and every /article/[slug]. Saving a DRAFT changes none of
   * those — a draft is not readable by anyone — yet the old code ran the full
   * purge on every draft save. That cost the editor the latency of five cache
   * writes AND threw away the ISR output for the whole content surface, so the
   * next visitor to each of those pages paid for a fresh render.
   *
   * Unpublishing counts as a change, hence checking the old status too.
   */
  const wasPublic = existing.status === "PUBLISHED";
  const isPublic = (status ?? existing.status) === "PUBLISHED";
  if (wasPublic || isPublic) {
    // after() runs once the response is sent, so the editor never waits on it.
    after(() => revalidateArticles(article.slug));
  }

  return NextResponse.json(article);
}

/** Rewrite an article's tags, but only when they actually differ. */
async function syncTags(
  articleId: string,
  currentIds: string[],
  raw: unknown
): Promise<void> {
  if (!Array.isArray(raw)) return;

  const tagIds = await upsertTags(raw as string[]);

  // An editor save resends the same tags every time. Comparing first turns the
  // common case into zero writes instead of a delete-all plus insert-all that
  // churns rows and takes two more round trips.
  const current = new Set(currentIds);
  const next = new Set(tagIds);
  const unchanged =
    current.size === next.size && [...next].every((t) => current.has(t));
  if (unchanged) return;

  await prisma.$transaction([
    prisma.articleTag.deleteMany({ where: { articleId } }),
    prisma.articleTag.createMany({
      data: tagIds.map((tagId) => ({ articleId, tagId })),
      skipDuplicates: true,
    }),
  ]);
}

/** A new unique slug, or undefined when the slug is unchanged. */
async function resolveSlug(
  raw: unknown,
  currentSlug: string
): Promise<string | undefined> {
  if (!raw || String(raw) === currentSlug) return undefined;

  const slug = generateSlug(String(raw));
  const taken = await prisma.article.findUnique({
    where: { slug },
    select: { id: true },
  });
  return taken ? `${slug}-${Date.now()}` : slug;
}

/** DELETE. Admin only. */
async function DELETEHandler(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const admin = await getCurrentAdmin();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await prisma.article.delete({ where: { id } });
  } catch {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  revalidateArticles();
  return NextResponse.json({ ok: true });
}

export const GET = withApiErrors(GETHandler);
export const PATCH = withApiErrors(PATCHHandler);
export const DELETE = withApiErrors(DELETEHandler);
