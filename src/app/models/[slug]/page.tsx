import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { promptCardSelect, PUBLISHED, JOIN } from "@/lib/queries";
import { siteConfig, absoluteUrl } from "@/lib/site-config";
import PromptCard from "@/components/prompt/PromptCard";
import { toPromptCardDTO } from "@/lib/prompt-card";

/**
 * Rendered on demand and cached, rather than prerendered at build.
 *
 * generateStaticParams was forcing every one of these pages to query the
 * database during `next build`. Against a scale-to-zero Neon instance that
 * made builds fail intermittently — the worst kind of failure. On-demand
 * rendering + revalidate keeps them cached and crawlable while removing the
 * build's dependency on the database entirely. Content updates also appear
 * without needing a rebuild.
 */
export const revalidate = 3600;

/**
 * Opts this route into ISR without prerendering anything at build time.
 *
 * WHY THE EMPTY ARRAY: `export const revalidate` alone does nothing on a
 * dynamic segment — without generateStaticParams Next treats the route as
 * fully dynamic and never writes it to the ISR cache (verify with
 * `dynamicRoutes` in .next/prerender-manifest.json, which was empty before
 * this). Returning [] generates no pages during `next build`, so the deploy
 * stays independent of the database — the property the comment above was
 * protecting — while `dynamicParams` (true by default) renders each slug on
 * first request and then caches it for `revalidate`.
 */
export async function generateStaticParams() {
  return [];
}


/** Shared by generateMetadata and the page — these ran the same query twice. */
const getModel = cache(async (slug: string) => {
  return prisma.aiModel.findUnique({ where: { slug } });
});

/**
 * Split a blurb into its paragraphs. The seed stores them separated by a
 * blank line (see AiModelDef.blurb); by convention the first one is the lede
 * and doubles as the meta description.
 */
function blurbParagraphs(blurb: string | null): string[] {
  return (blurb ?? "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Trim to `max` on a word boundary rather than mid-word. */
function truncate(text: string, max = 155): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 0 ? cut.slice(0, lastSpace) : cut).replace(/[,;:—-]$/, "")}…`;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const model = await getModel(slug);
  if (!model) return { title: "Model not found" };

  // Only the lede — the later paragraphs cover limitations and prompting, so
  // slicing across all of them produced a description that cut off mid-topic.
  const [lede] = blurbParagraphs(model.blurb);

  return {
    title: `${model.name} prompts`,
    description: truncate(lede || `Free copy-paste prompts for ${model.name}.`),
    alternates: { canonical: absoluteUrl(`/models/${model.slug}`) },
  };
}

export default async function ModelPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const model = await getModel(slug);
  if (!model) notFound();

  const [prompts, others] = await Promise.all([
    prisma.prompt.findMany({
      ...JOIN,
      where: { ...PUBLISHED, modelId: model.id },
      select: promptCardSelect,
      orderBy: [{ featured: "desc" }, { copies: "desc" }],
      take: 48,
    }),
    prisma.aiModel.findMany({
      where: { id: { not: model.id } },
      orderBy: { order: "asc" },
      select: { slug: true, name: true },
    }),
  ]);

  const [lede, ...rest] = blurbParagraphs(model.blurb);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${model.name} prompts | ${siteConfig.name}`,
    description: lede || undefined,
    url: absoluteUrl(`/models/${model.slug}`),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: prompts.length,
      itemListElement: prompts.slice(0, 20).map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: absoluteUrl(`/prompts/${p.slug}`),
        name: p.title,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <section className="grain border-b-2 border-ink bg-paper-warm">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <nav aria-label="Breadcrumb" className="mb-4 text-xs text-muted-foreground">
            <Link href="/prompts" className="hover:text-foreground hover:underline">
              Prompts
            </Link>
            <span className="mx-1.5">/</span>
            <span>{model.name}</span>
          </nav>

          <h1 className="font-display text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
            {model.name} prompts
          </h1>
          {lede && (
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
              {lede}
            </p>
          )}
          {model.url && (
            <a
              href={model.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center gap-1.5 rounded-md border-2 border-ink bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-lime"
            >
              Open {model.name} <ArrowUpRight className="h-3 w-3" />
            </a>
          )}
        </div>
      </section>

      <div className="mx-auto max-w-6xl px-4 py-10">
        {prompts.length === 0 ? (
          <div className="rounded-md border-2 border-dashed border-rule-strong p-12 text-center">
            <p className="font-display text-lg font-bold text-foreground">
              No {model.name} prompts yet
            </p>
            <Link href="/prompts" className="mt-1 inline-block text-sm text-link hover:underline">
              Browse the full library
            </Link>
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-muted-foreground">
              {prompts.length} prompt{prompts.length === 1 ? "" : "s"}
            </p>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {prompts.map((p) => (
                <PromptCard key={p.id} prompt={toPromptCardDTO(p)} featured={p.featured} />
              ))}
            </div>
          </>
        )}

        {rest.length > 0 && (
          <section className="mt-12 border-t border-border pt-8">
            <h2 className="font-display text-2xl font-bold tracking-tight text-foreground">
              About {model.name}
            </h2>
            <div className="mt-4 max-w-2xl space-y-4">
              {rest.map((p, i) => (
                <p key={i} className="text-base leading-relaxed text-muted-foreground">
                  {p}
                </p>
              ))}
            </div>
          </section>
        )}

        <section className="mt-12 border-t border-border pt-8">
          <h2 className="mb-4 font-display text-lg font-bold text-foreground">Other models</h2>
          <div className="flex flex-wrap gap-2">
            {others.map((m) => (
              <Link
                key={m.slug}
                href={`/models/${m.slug}`}
                className="rounded-sm border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-ink hover:text-foreground"
              >
                {m.name}
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
