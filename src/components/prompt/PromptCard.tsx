"use client";

import Link from "next/link";
import { Copy, Images, Lock } from "lucide-react";
import { cn, formatNumber } from "@/lib/utils";
import { formatPrice } from "@/lib/prompt-access";
import { chipClass } from "@/lib/categories";
import { getOutputTypeByValue } from "@/lib/prompts";
import LikeButton from "./LikeButton";
import CardCopyButton from "./CardCopyButton";
import PromptCardShell from "./PromptCardShell";
import type { PromptCardDTO } from "@/lib/prompt-card";

/**
 * A prompt's example image has to be the real output of running it, which
 * means new prompts legitimately have none until someone generates one.
 * Rather than a broken-image gap, those render a typographic panel showing
 * the prompt text itself on the output type's spot colour — which reads as
 * deliberate and stays useful.
 *
 * Takes `preview`, not the body: for a paid prompt the DTO only ever carries
 * a teaser, so the paywall holds even on the fallback path.
 */
function Fallback({ preview, chip }: { preview: string; chip: string }) {
  return (
    <div className={cn("relative h-full w-full overflow-hidden", chipClass(chip))}>
      {/* opacity-85 rather than 70: on the dark-green chip the paired
          foreground is white, and fading it further made the text unreadable. */}
      <p className="absolute inset-0 p-4 font-mono text-[10px] leading-snug opacity-85">
        {preview}
      </p>
      {/* Fades the text out at the bottom so it reads as a texture, not a
          truncated paragraph. Uses the chip's own colour, not black, so it
          works on both light and dark spot fills. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-current to-transparent opacity-90" />
    </div>
  );
}

/**
 * NOW A CLIENT COMPONENT. The /prompts grid paginates client-side through
 * React Query, so the card has to render on the client; the server pages that
 * still render cards (home, pillar, tag, search) import it unchanged — a
 * client component is perfectly importable from a server one.
 *
 * It takes a PromptCardDTO rather than a Prisma row. That is load-bearing for
 * the paywall, not a style preference — see the note in src/lib/prompt-card.ts.
 */
export default function PromptCard({
  prompt,
  featured = false,
  className,
}: {
  prompt: PromptCardDTO;
  featured?: boolean;
  className?: string;
}) {
  const output = getOutputTypeByValue(prompt.outputType);
  const chip = output?.chip ?? prompt.chip ?? "lime";
  // `body` is null exactly when the prompt is paid, so this one check gates
  // both the copy button and the price badge's lock.
  const paid = prompt.body === null;

  return (
    <PromptCardShell
      title={prompt.title}
      images={prompt.examples}
      featured={featured}
      fallback={<Fallback preview={prompt.preview} chip={chip} />}
      className={className}
    >
      {/* Top rail: what it makes, what shape it comes out, what it costs. */}
      <div className="flex items-start justify-between gap-2 p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {output && (
            <span
              className={cn(
                "inline-flex items-center rounded-sm px-2 py-0.5 text-[11px] font-semibold leading-5",
                chipClass(output.chip),
              )}
            >
              {output.short}
            </span>
          )}
          {prompt.aspectRatio && (
            <span className="inline-flex items-center rounded-sm bg-black/55 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-5 text-white backdrop-blur-sm">
              {prompt.aspectRatio}
            </span>
          )}
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-sm border-2 border-ink px-1.5 py-0.5 text-[11px] font-bold leading-4",
            paid ? "bg-lime text-ink" : "bg-bone/90 text-ink",
          )}
        >
          {paid && <Lock className="h-2.5 w-2.5" />}
          {formatPrice(prompt.priceCents, prompt.currency)}
        </span>
      </div>

      {/* Caption block, bottom-anchored over the gradient. */}
      <div className="mt-auto flex flex-col gap-2 p-4 pt-0">
        <h3 className="font-display text-lg font-bold leading-snug text-white">
          {/* The ::after is the card's click target — it covers the whole
              card, so this anchor is both the visible title and the hit area.
              See PromptCardShell for the layering. */}
          <Link
            href={`/prompts/${prompt.slug}`}
            className="pointer-events-auto after:absolute after:inset-0 after:content-[''] focus-visible:underline focus-visible:outline-none"
          >
            {prompt.title}
          </Link>
        </h3>

        {prompt.description && (
          <p className="line-clamp-2 text-sm leading-relaxed text-white/80">
            {prompt.description}
          </p>
        )}

        {/* `relative` puts this row in the positioned layer after the title
            link's ::after, so the buttons sit above the card-wide hit area
            instead of under it. */}
        <div className="relative flex items-end justify-between gap-3 pt-1">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3 text-xs font-medium text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <Copy className="h-3.5 w-3.5" />
                {formatNumber(prompt.copies)}
              </span>
              {prompt.examples.length > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <Images className="h-3.5 w-3.5" />
                  {prompt.examples.length}
                </span>
              )}
            </div>

            {/* pointer-events-auto: the caption layer lets clicks fall through
                to the card's stretched link, so every control has to opt back
                in individually. */}
            <LikeButton
              promptId={prompt.id}
              initialCount={prompt.likeCount}
              detectLiked
              className="pointer-events-auto w-fit rounded-full border-white/30 bg-black/40 px-2.5 py-1 text-white backdrop-blur-sm hover:border-white hover:text-white"
            />
          </div>

          {/* Paid prompts get no copy button — the body is withheld at the DTO
              boundary and never reaches the client at all. */}
          {prompt.body !== null && (
            <CardCopyButton
              promptId={prompt.id}
              body={prompt.body}
              className="pointer-events-auto"
            />
          )}
        </div>
      </div>
    </PromptCardShell>
  );
}
