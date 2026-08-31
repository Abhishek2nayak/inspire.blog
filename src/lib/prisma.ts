import { PrismaClient, Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient;
  sqlCount: { n: number };
};

/**
 * Count SQL statements actually sent to the database.
 *
 * COUNT STATEMENTS, NOT PRISMA CALLS. This distinction is the whole reason the
 * operation bill was a mystery: one `prisma.article.findFirst` with
 * articleDetailInclude used to emit nineteen statements, because Prisma's
 * default relation strategy issues a round trip per relation. Auditing the
 * code by counting `prisma.*` call sites therefore under-reports by 4-19x.
 *
 * The `query` event fires once per real statement, so this is the number your
 * provider bills. Kept on globalThis so dev hot-reload doesn't reset it.
 */
const counter = globalForPrisma.sqlCount ?? { n: 0 };
globalForPrisma.sqlCount = counter;

/**
 * Whether to ask the engine for query events at all.
 *
 * OFF IN PRODUCTION ON PURPOSE, AND IT MUST STAY THAT WAY. Listing
 * `{ emit: "event", level: "query" }` tells the Prisma query *engine* to
 * serialize every statement's full SQL text and parameters and ship them
 * across the engine->JS boundary. With `relationLoadStrategy: "join"` those
 * statements are hundreds of characters of LATERAL join, and we were paying
 * to stringify each one on every serverless invocation to feed a counter that
 * nothing in production reads. That showed up as Fluid Active CPU.
 *
 * Removing the `$on` listener alone would NOT have fixed it — the `log` array
 * is what enables emission in the engine, so the entry itself has to go.
 *
 * To re-run a statement audit, set LOG_SQL=1 (works in any environment).
 */
const AUDIT_SQL = process.env.NODE_ENV !== "production" || process.env.LOG_SQL === "1";

/** Total statements issued since process start. Always 0 unless AUDIT_SQL. */
export const sqlCount = () => counter.n;

/**
 * Measure the statements issued by one unit of work.
 *
 *     const { result, sql } = await countSql(() => getArticle(slug));
 *     console.log(`${sql} statements`);
 *
 * Note this counts process-wide, so it is only exact when nothing else is
 * running concurrently — fine for a local `next dev` audit, not for
 * attributing statements under production load. Requires AUDIT_SQL; without
 * it the engine emits no events and this always reports 0.
 */
export async function countSql<T>(fn: () => Promise<T>): Promise<{ result: T; sql: number }> {
  const before = counter.n;
  const result = await fn();
  return { result, sql: counter.n - before };
}

function createClient(): PrismaClient {
  // Production path: errors only. No query-event emission anywhere in the
  // engine, which is the point — see AUDIT_SQL above.
  if (!AUDIT_SQL) {
    return new PrismaClient({ log: [{ emit: "stdout", level: "error" }] });
  }

  const client = new PrismaClient({
    log: [
      { emit: "event", level: "query" },
      { emit: "stdout", level: "error" },
      { emit: "stdout", level: "warn" },
    ],
  });

  client.$on("query", (e: Prisma.QueryEvent) => {
    counter.n += 1;
    if (process.env.LOG_SQL) {
      // Truncated: an include-heavy statement is hundreds of characters and
      // the shape is what matters, not the full text.
      console.log(`[sql #${counter.n}] ${e.duration}ms  ${e.query.slice(0, 140)}`);
    }
  });

  return client;
}

export const prisma = globalForPrisma.prisma || createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
