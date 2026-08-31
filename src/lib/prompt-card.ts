import type { PromptCardRow } from "./queries";
import { teaser } from "./prompt-access";

/**
 * The serialized shape a prompt card renders from.
 *
 * WHY THIS EXISTS AT ALL — READ BEFORE CHANGING IT.
 *
 * PromptCard used to be a server component, so `prompt.body` only crossed the
 * network for free prompts (as an explicit prop to CardCopyButton). Now that
 * the /prompts grid renders client-side, handing a raw Prisma row to the card
 * would serialize every column of every prompt into the payload — including
 * the body of paid prompts, which is the thing being sold. Anyone could read
 * it out of the JSON.
 *
 * So the paywall is enforced HERE, at the boundary, by never putting a paid
 * body into the DTO in the first place. Not by hiding it in the UI, and not
 * at the call site — every path that renders a card goes through this mapper.
 *
 * The same mapper runs on the server pages that still render cards, so there
 * is exactly one definition of "what a card is allowed to know".
 */
export type PromptCardDTO = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  outputType: string;
  aspectRatio: string | null;
  priceCents: number;
  currency: string;
  copies: number;
  likeCount: number;
  featured: boolean;
  /** Riso chip token from the prompt's category, or null to fall back. */
  chip: string | null;
  /**
   * Text for the no-example fallback panel, pre-truncated server-side.
   * For a paid prompt this is a deliberate teaser — never the whole body.
   */
  preview: string;
  /**
   * The full copy-paste payload, for CardCopyButton.
   * `null` for paid prompts. See the note above: this is the paywall.
   */
  body: string | null;
  examples: { url: string; alt: string; isVideo: boolean }[];
};

/** How much of the body the fallback panel can show. Matches the old slice. */
const PREVIEW_CHARS = 320;

export function toPromptCardDTO(prompt: PromptCardRow): PromptCardDTO {
  const paid = prompt.priceCents > 0;

  return {
    id: prompt.id,
    slug: prompt.slug,
    title: prompt.title,
    description: prompt.description,
    outputType: prompt.outputType,
    aspectRatio: prompt.aspectRatio,
    priceCents: prompt.priceCents,
    currency: prompt.currency,
    copies: prompt.copies,
    likeCount: prompt.likeCount,
    featured: prompt.featured,
    chip: prompt.category?.chip ?? null,
    // teaser() cuts on a word boundary and refuses to give away a short
    // prompt whole, which a plain slice would.
    preview: paid ? teaser(prompt.body, PREVIEW_CHARS) : prompt.body.slice(0, PREVIEW_CHARS),
    body: paid ? null : prompt.body,
    examples: prompt.examples.map((example) => ({
      url: example.url,
      alt: example.alt || prompt.title,
      isVideo: example.isVideo,
    })),
  };
}
