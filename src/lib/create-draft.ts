import { prisma } from "./prisma";
import { generateSlug, calculateReadTime, getExcerpt } from "./utils";
import { sanitizeHtml } from "./sanitize";
import { upsertTags } from "./tags";
import type { GeneratedArticle } from "./ai-writer";

/**
 * Persist a generated article as an UNPUBLISHED draft (status: DRAFT).
 * The admin reviews and publishes it from /editor/[id].
 *
 * Content is sanitized here, on write, so unsafe HTML never reaches the DB —
 * the model produces this markup, so it is untrusted input like any other.
 */
export async function createDraftFromArticle(
  article: GeneratedArticle,
  authorId: string
) {
  const content = sanitizeHtml(article.contentHtml);
  const readTime = calculateReadTime(content);
  const excerpt = article.excerpt?.trim() || getExcerpt(content);

  /* Three independent lookups — a slug collision check, the tag upsert and the
     category resolve. They touch different tables and none feeds another, so
     they run concurrently rather than as three sequential round trips. */
  const base = generateSlug(article.slug || article.title);
  const [taken, tagIds, category] = await Promise.all([
    prisma.article.findUnique({ where: { slug: base }, select: { id: true } }),
    upsertTags(article.tags || []),
    article.category
      ? prisma.category.findUnique({
          where: { slug: article.category },
          select: { id: true },
        })
      : Promise.resolve(null),
  ]);

  const slug = taken ? `${base}-${Date.now()}` : base;
  const categoryId = category?.id ?? null;

  return prisma.article.create({
    data: {
      title: article.title,
      slug,
      content,
      excerpt,
      status: "DRAFT",
      metaTitle: article.metaTitle,
      metaDesc: article.metaDesc,
      readTime,
      authorId,
      categoryId,
      tags: { create: tagIds.map((tagId) => ({ tagId })) },
    },
  });
}
