import { prisma } from "./prisma";
import { getCurrentUser } from "./session";
import { isPaid } from "./prompt-format";

/**
 * Who is allowed to see a paid prompt's full text.
 *
 * SECURITY NOTE: a locked body must never reach the browser. It is not enough
 * to hide it with CSS or to skip rendering it — anything passed into a client
 * component, a JSON-LD block, or a meta tag is readable in "view source".
 * Every read path goes through `resolvePromptAccess`, which strips the body
 * server-side before it is serialised.
 *
 * SERVER ONLY. This module reaches for Prisma and the session, so importing it
 * from a "use client" file pulls the Postgres driver into the browser bundle.
 * The presentation helpers live in prompt-format.ts for exactly that reason.
 */

export interface PromptAccess {
  /** Free, purchased, own listing, or admin. */
  unlocked: boolean;
  /** Why it is unlocked — useful for the UI copy. */
  reason: "free" | "purchased" | "owner" | "admin" | "locked";
}

export async function resolvePromptAccess(prompt: {
  id: string;
  priceCents: number;
  authorId: string;
}): Promise<PromptAccess> {
  if (!isPaid(prompt)) return { unlocked: true, reason: "free" };

  const user = await getCurrentUser();
  if (!user?.id) return { unlocked: false, reason: "locked" };

  if (user.id === prompt.authorId) return { unlocked: true, reason: "owner" };

  const [me, purchase] = await Promise.all([
    prisma.user.findUnique({ where: { id: user.id }, select: { role: true } }),
    prisma.purchase.findUnique({
      where: { userId_promptId: { userId: user.id, promptId: prompt.id } },
      select: { status: true },
    }),
  ]);

  if (me?.role === "ADMIN") return { unlocked: true, reason: "admin" };
  if (purchase?.status === "COMPLETED") return { unlocked: true, reason: "purchased" };

  return { unlocked: false, reason: "locked" };
}
