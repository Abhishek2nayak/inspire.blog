/**
 * Pure prompt presentation helpers — no database, no session, no Node APIs.
 *
 * Split out of prompt-access.ts deliberately. That module imports Prisma, and
 * client components only ever wanted `formatPrice`; a single module-level
 * import was enough to pull the Postgres driver into the browser bundle. The
 * boundary is the point: anything importable from a "use client" file lives
 * here, anything touching the database stays in prompt-access.ts.
 */

export function isPaid(prompt: { priceCents: number }): boolean {
  return prompt.priceCents > 0;
}

/**
 * A short teaser of a locked prompt.
 *
 * Enough to judge the writing style, not enough to reconstruct the prompt.
 * Cut on a word boundary so it doesn't end mid-word.
 */
export function teaser(body: string, chars = 140): string {
  if (body.length <= chars) {
    // Very short prompts would be given away entirely by a "preview", so
    // show only the first half.
    const half = Math.max(40, Math.floor(body.length / 2));
    return body.slice(0, half).trimEnd();
  }
  const cut = body.slice(0, chars);
  return cut.slice(0, cut.lastIndexOf(" ")).trimEnd();
}

/**
 * Assemble the whole listing into one paste-ready string.
 *
 * Readers were having to copy the body, the negative prompt and the
 * parameters separately and stitch them together by hand — which is exactly
 * the busywork this site exists to remove.
 *
 * The shape depends on the tool. Midjourney-style CLI flags take the negative
 * inline as `--no ...` on the same line; everything else expects it on its own
 * labelled line. Detected from the parameters rather than the model name, so
 * a new Midjourney-like tool works without a code change.
 */
export function buildFullPrompt(prompt: {
  body: string;
  negative?: string | null;
  parameters?: string | null;
}): string {
  const body = prompt.body.trim();
  const negative = prompt.negative?.trim();
  const params = prompt.parameters?.trim();

  const cliStyle = Boolean(params && /(^|\s)--\w/.test(params));

  if (cliStyle) {
    // Midjourney and friends: one line, negative folded in as --no.
    const alreadyHasNo = /(^|\s)--no(\s|$)/.test(params!);
    const noFlag = negative && !alreadyHasNo ? ` --no ${negative}` : "";
    return `${body}${noFlag} ${params}`.replace(/\s+/g, " ").trim();
  }

  const parts = [body];
  if (negative) parts.push(`Negative prompt: ${negative}`);
  if (params) parts.push(params);
  return parts.join("\n\n");
}

/** Money formatting. Prices are stored as integer cents. */
export function formatPrice(cents: number, currency = "USD"): string {
  if (cents === 0) return "Free";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** Split a price into platform fee and seller earnings, in whole cents. */
export function splitPrice(priceCents: number, feePercent: number) {
  const platformFeeCents = Math.round((priceCents * feePercent) / 100);
  return {
    platformFeeCents,
    sellerEarnsCents: priceCents - platformFeeCents,
  };
}
