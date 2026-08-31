import { prisma } from "./prisma";
import { getCurrentUser } from "./session";
import { isPaid } from "./prompt-access";

/**
 * SERVER ONLY. Split out of ./prompt-access.ts because that module is imported
 * by client components (PromptCard, ModerationQueue) for its pure formatting
 * helpers — and a top-level `prisma` import anywhere in that graph gets
 * bundled for the browser, where PrismaClient throws on construction.
 *
 * Everything here reads the session or the database. Everything that does not
 * belongs in ./prompt-access.ts so the client can share it.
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
