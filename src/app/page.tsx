import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/prisma";
import {
  promptCardSelect,
  toolCardInclude,
  articleCardInclude,
  PUBLISHED,
  JOIN,
} from "@/lib/queries";
// Aliased: the bare names collide with the PromptCard/ToolCard components below.
import type {
  PromptCardRow as PromptCardRowData,
  ToolCard as ToolCardData,
  ArticleCardData,
} from "@/lib/queries";
import { safeQuery } from "@/lib/safe-query";
import { OUTPUT_TYPES } from "@/lib/prompts";
import { CLUSTERS, chipClass } from "@/lib/categories";
import type { Metadata } from "next";
import { siteConfig } from "@/lib/site-config";
import PromptCard from "@/components/prompt/PromptCard";
import { toPromptCardDTO } from "@/lib/prompt-card";
import ToolCard from "@/components/tool/ToolCard";
import ArticleCard from "@/components/article/ArticleCard";
import NewsletterSignup from "@/components/shared/NewsletterSignup";
import { HeroCarousel } from "@/components/ui/hero-carousel";
import { HERO_IMAGES, HERO_STATS } from "./conts";

export const metadata: Metadata = {
  alternates: { canonical: siteConfig.url },
};

export const revalidate = 900;

function SectionHeading({
  title,
  href,
  linkLabel,
}: {
  title: string;
  href: string;
  linkLabel: string;
}) {
  return (
    <div className="mb-5 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {title}
      </h2>
      <Link
        href={href}
        className="shrink-0 text-sm font-medium text-link hover:underline"
      >
        {linkLabel} →
      </Link>
    </div>
  );
}

export default async function HomePage() {
  const [featuredPrompts, topTools, latestArticles, promptCategories] =
    await safeQuery(
      () =>
        Promise.all([
          prisma.prompt.findMany({
            ...JOIN,
            where: PUBLISHED,
            select: promptCardSelect,
            orderBy: [{ featured: "desc" }, { copies: "desc" }],
            take: 6,
          }),
          prisma.tool.findMany({
            ...JOIN,
            where: PUBLISHED,
            include: toolCardInclude,
            orderBy: [{ featured: "desc" }, { name: "asc" }],
            take: 6,
          }),
          prisma.article.findMany({
            ...JOIN,
            where: PUBLISHED,
            include: articleCardInclude,
            orderBy: { publishedAt: "desc" },
            take: 4,
          }),
          // Category-wise prompt shelves — each category that has at least one
          // published prompt gets its own row further down the page, so
          // browsing by topic doesn't require a click through to /categories.
          prisma.category.findMany({
            ...JOIN,
            where: { prompts: { some: PUBLISHED } },
            orderBy: { order: "asc" },
            take: 6,
            select: {
              id: true,
              name: true,
              slug: true,
              chip: true,
              prompts: {
                where: PUBLISHED,
                select: promptCardSelect,
                orderBy: [{ featured: "desc" }, { copies: "desc" }],
                take: 4,
              },
            },
          }),
        ]),
      [[], [], [], []] as [
        PromptCardRowData[],
        ToolCardData[],
        ArticleCardData[],
        {
          id: string;
          name: string;
          slug: string;
          chip: string;
          prompts: PromptCardRowData[];
        }[],
      ],
    );

  console.log("topTools", topTools);

  return (
    <>
      <section className=" overflow-hidden border-b-2 border-ink bg-background/95 ">
        {/* Copy sits above the carousel and is centred over it — the images
            are the proof, so they read as the answer to the headline. */}

        <HeroCarousel images={HERO_IMAGES} className="mt-10 sm:mt-14" />

        <div className="mx-auto max-w-6xl px-4 pb-16 sm:pb-20">
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              href="/prompts"
              className="inline-flex items-center gap-2 rounded-md border-2 border-ink bg-lime px-5 py-2.5 text-sm font-semibold text-ink shadow-[3px_3px_0_0_var(--ink)] transition-all hover:translate-x-[1px] hover:translate-y-[1px] hover:bg-lime-deep hover:shadow-[2px_2px_0_0_var(--ink)]"
            >
              Browse prompts <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center gap-2 rounded-md border-2 border-ink px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-card"
            >
              Compare tools
            </Link>
          </div>
        </div>

        <div className="mx-auto grid max-w-3xl grid-cols-3 divide-x-2 divide-ink/15 text-center mb-10">
          {HERO_STATS.map((s) => (
            <div key={s.label} className="px-2">
              <p className="font-display text-2xl font-bold text-foreground sm:text-3xl">
                {s.value}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Browse by what you're making ─────────────────────────────── */}

      {/* ── Featured prompts ─────────────────────────────────────────── */}
      {featuredPrompts.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14">
          <SectionHeading
            title="Prompts worth stealing"
            href="/prompts"
            linkLabel="All prompts"
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {featuredPrompts.map((p) => (
              <PromptCard key={p.id} prompt={toPromptCardDTO(p)} featured={p.featured} />
            ))}
          </div>
        </section>
      )}
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <h2 className="mb-4 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
            What are you making?
          </h2>
          <div className="flex flex-wrap gap-2">
            {OUTPUT_TYPES.map((o) => (
              <Link
                key={o.slug}
                href={`/prompts/for/${o.slug}`}
                className={`rounded-sm border-2 border-ink px-3 py-1.5 text-sm font-semibold transition-transform hover:-translate-y-0.5 ${chipClass(
                  o.chip,
                )}`}
              >
                {o.name}
              </Link>
            ))}
          </div>
        </div>
      </section>
      {/* ── Topics ───────────────────────────────────────────────────── */}
      <section className="border-y border-border bg-paper-cool">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <SectionHeading
            title="Browse by topic"
            href="/categories"
            linkLabel="All topics"
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CLUSTERS.map((c) => (
              <Link
                key={c.slug}
                href={`/category/${c.slug}`}
                className="group rounded-md border border-border bg-card p-5 transition-colors hover:border-ink"
              >
                <span
                  className={`inline-block rounded-sm px-2 py-0.5 text-[11px] font-semibold ${chipClass(
                    c.chip,
                  )}`}
                >
                  {c.tagline}
                </span>
                <h3 className="mt-3 font-display text-lg font-bold text-foreground group-hover:underline">
                  {c.name}
                </h3>
                <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
                  {c.description}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ── Category-wise prompts ───────────────────────────────────────
          A shelf per category, so browsing by topic doesn't require a
          click through to /categories — the topic cards above are the
          index, these are the preview. */}
      {promptCategories.map((category) =>
        category.prompts.length > 0 ? (
          <section key={category.id} className="mx-auto max-w-6xl px-4 py-14">
            <SectionHeading
              title={`${category.name} prompts`}
              href={`/prompts?category=${category.slug}`}
              linkLabel="All"
            />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {category.prompts.map((p) => (
                <PromptCard key={p.id} prompt={toPromptCardDTO(p)} featured={p.featured} />
              ))}
            </div>
          </section>
        ) : null,
      )}

      {/* ── Tools ────────────────────────────────────────────────────── */}
      {topTools.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14">
          <SectionHeading
            title="Tools that earn their place"
            href="/tools"
            linkLabel="All tools"
          />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {topTools.map((t) => (
              <ToolCard key={t.id} tool={t} featured={t.featured} />
            ))}
          </div>
        </section>
      )}

      {/* ── Tutorials ────────────────────────────────────────────────── */}
      {latestArticles.length > 0 && (
        <section className="border-t border-border bg-card">
          <div className="mx-auto max-w-6xl px-4 py-14">
            <SectionHeading
              title="Step-by-step tutorials"
              href="/tutorials"
              linkLabel="All tutorials"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {latestArticles.map((a) => (
                <ArticleCard key={a.id} article={a} featured={a.featured} />
              ))}
            </div>
          </div>
        </section>
      )}

      <NewsletterSignup
        variant="hero"
        title="New prompts, every week"
        description={`One email a week from ${siteConfig.name}: the best new prompts, plus what actually changed in the tools.`}
      />
    </>
  );
}
