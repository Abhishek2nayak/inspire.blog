import { prisma } from "./prisma";
import { generateSlug } from "./utils";

/**
 * Upsert tags by slug and return their ids, in the order they were given.
 *
 * Shared by every draft creator (article / prompt / tool) and by the seed —
 * this loop used to be copy-pasted, which is how the three copies drifted.
 *
 * BATCHED, NOT A LOOP. The previous version awaited one `tag.upsert` per name,
 * so saving an article with eight tags cost eight sequential round trips to
 * the database. Round-trip latency dominates a write like this — the queries
 * themselves are trivial — so an eight-tag save spent most of its time waiting
 * on the network, once per tag, in series. This does the same work in two
 * statements regardless of tag count.
 *
 * `createMany` + `skipDuplicates` compiles to ON CONFLICT DO NOTHING, which
 * covers both unique constraints on Tag (name and slug). Two names that slugify
 * the same ("AI Art" / "ai art") therefore collapse onto one row, which is what
 * the old `upsert({ where: { slug } })` did too.
 */
export async function upsertTags(names: string[]): Promise<string[]> {
  const rows: { name: string; slug: string }[] = [];
  const seen = new Set<string>();

  for (const name of names) {
    const slug = generateSlug(name);
    // A name that slugifies to nothing ("!!!") would violate the unique
    // constraint on an empty slug and take the whole save down with it.
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    rows.push({ name, slug });
  }

  if (rows.length === 0) return [];

  await prisma.tag.createMany({ data: rows, skipDuplicates: true });

  const found = await prisma.tag.findMany({
    where: { slug: { in: rows.map((r) => r.slug) } },
    select: { id: true, slug: true },
  });

  // Re-order to match the input: callers persist these as an ordered list.
  const idBySlug = new Map(found.map((t) => [t.slug, t.id]));
  return rows
    .map((r) => idBySlug.get(r.slug))
    .filter((id): id is string => Boolean(id));
}
