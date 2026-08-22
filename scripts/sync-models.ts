/**
 * Sync the AiModel table with AI_MODELS in src/lib/prompts.ts.
 *
 *   npm run sync-models            # apply
 *   npm run sync-models -- --dry   # show what would change, write nothing
 *
 * WHY THIS EXISTS RATHER THAN `npm run db:seed:structure`:
 * the seed also upserts admin users (and hard-requires ADMIN_EMAILS) and,
 * more importantly, runs
 *
 *     prisma.category.deleteMany({ where: { slug: { notIn: CLUSTERS } } })
 *
 * which DELETES any category that isn't hardcoded in src/lib/categories.ts —
 * including ones created through the category dashboard. That is fine on a
 * fresh database and destructive on a live one. This script touches the
 * AiModel table and nothing else, so it is safe to run against production.
 *
 * Existing prompts keep their model association: rows are matched on `slug`
 * and updated in place, never deleted and recreated (which would null out
 * every Prompt.modelId pointing at them).
 */
import { createNodePrismaClient } from "../src/lib/prisma-node";
import { AI_MODELS } from "../src/lib/prompts";

const prisma = createNodePrismaClient();

async function main() {
  const dryRun = process.argv.includes("--dry");
  if (dryRun) console.log("\n  DRY RUN — no writes\n");

  let created = 0;
  let updated = 0;
  let unchanged = 0;

  // One read for the whole table rather than a findUnique per model. Nine
  // sequential round trips against a pooled/scale-to-zero Postgres is exactly
  // where a dropped connection leaves the sync half-applied.
  const existingRows = await prisma.aiModel.findMany({
    select: { slug: true, name: true, vendor: true, kind: true, url: true, blurb: true, order: true },
  });
  const bySlug = new Map(existingRows.map((r) => [r.slug, r]));

  for (const [i, m] of AI_MODELS.entries()) {
    const existing = bySlug.get(m.slug);

    const next = {
      name: m.name,
      vendor: m.vendor,
      kind: m.kind,
      url: m.url,
      blurb: m.blurb,
      order: i,
    };

    if (!existing) {
      if (!dryRun) {
        await prisma.aiModel.create({ data: { slug: m.slug, ...next } });
      }
      created++;
      console.log(`  + ${m.slug}  (new)`);
      continue;
    }

    const differs =
      existing.name !== next.name ||
      existing.vendor !== next.vendor ||
      existing.kind !== next.kind ||
      existing.url !== next.url ||
      existing.blurb !== next.blurb ||
      existing.order !== next.order;

    if (!differs) {
      unchanged++;
      continue;
    }

    if (!dryRun) {
      await prisma.aiModel.update({ where: { slug: m.slug }, data: next });
    }
    updated++;

    const blurbChanged = existing.blurb !== next.blurb;
    const oldLen = existing.blurb?.length ?? 0;
    console.log(
      `  ~ ${m.slug}${blurbChanged ? `  blurb ${oldLen} -> ${next.blurb.length} chars` : ""}`
    );
  }

  // Deliberately NOT deleting models absent from AI_MODELS. A model row that
  // disappears takes its /models/[slug] page with it and orphans every prompt
  // pointing at it — if you really mean to retire one, do it explicitly.
  const codeSlugs = new Set(AI_MODELS.map((m) => m.slug));
  const orphans = existingRows.filter((r) => !codeSlugs.has(r.slug));
  if (orphans.length > 0) {
    console.log(
      `\n  note: ${orphans.length} model(s) in the DB but not in AI_MODELS ` +
        `(left untouched): ${orphans.map((o) => o.slug).join(", ")}`
    );
  }

  console.log(
    `\n  ${created} created, ${updated} updated, ${unchanged} unchanged` +
      `${dryRun ? "  (dry run — nothing written)" : ""}\n`
  );
}

main()
  .catch((e) => {
    console.error(`\n${e instanceof Error ? e.message : e}\n`);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
