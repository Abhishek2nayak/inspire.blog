import { PrismaClient, Prisma } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { PoolConfig } from "pg";

const globalForPrisma = globalThis as unknown as {
  prismaHolder: { client?: PrismaClient; key?: string };
  sqlCount: { n: number };
};

/**
 * Count SQL statements actually sent to the database.
 *
 * COUNT STATEMENTS, NOT PRISMA CALLS. This distinction is the whole reason the
 * operation bill was a mystery: one `prisma.article.findFirst` with
 * articleDetailInclude used to emit nineteen statements, because Prisma's
 * default relation strategy issues a round trip per relation. Auditing the
 * code by counting `prisma.*` call sites therefore under-reports by 4–19×.
 *
 * The `query` event fires once per real statement, so this is the number your
 * provider bills. Kept on globalThis so dev hot-reload doesn't reset it.
 */
const counter = globalForPrisma.sqlCount ?? { n: 0 };
globalForPrisma.sqlCount = counter;

/** Total statements issued since process start. */
export const sqlCount = () => counter.n;

/**
 * Measure the statements issued by one unit of work.
 *
 *     const { result, sql } = await countSql(() => getArticle(slug));
 *     console.log(`${sql} statements`);
 *
 * Note this counts process-wide, so it is only exact when nothing else is
 * running concurrently — fine for a local `next dev` audit, not for
 * attributing statements under production load.
 */
export async function countSql<T>(fn: () => Promise<T>): Promise<{ result: T; sql: number }> {
  const before = counter.n;
  const result = await fn();
  return { result, sql: counter.n - before };
}

/** The subset of the Hyperdrive binding we use. */
interface HyperdriveBinding {
  host?: string;
  port?: number | string;
  user?: string;
  password?: string;
  database?: string;
}

/** What pg needs to open a connection, plus a safe-to-log description. */
type DbTarget = { config: PoolConfig; source: string; label: string };

/**
 * Work out how to reach Postgres in whichever runtime we happen to be in.
 *
 * On Cloudflare the Worker never talks to Supabase directly: Hyperdrive pools
 * connections at the edge and proxies to Supabase behind it. That binding only
 * exists inside a request, which is why this resolves lazily on first use
 * rather than at module load.
 *
 * Everything else — `next build` prerendering the ISR pages, `next dev`, and
 * the tsx scripts — runs in plain Node with no Cloudflare context, hits the
 * catch, and uses DATABASE_URL (Supabase's transaction pooler) as before.
 */
function resolveDbTarget(): DbTarget {
  try {
    const { env } = getCloudflareContext() as unknown as {
      env: Record<string, HyperdriveBinding | undefined>;
    };
    const hd = env?.HYPERDRIVE;

    if (hd?.host) {
      /**
       * Discrete fields, deliberately NOT hd.connectionString.
       *
       * pg parses a connection string by calling `new URL()`, and workerd's URL
       * implementation rejects non-special schemes: `new URL("postgresql://…")`
       * throws "Invalid URL string." there while parsing fine in Node. Handing
       * pg the parts skips string parsing altogether.
       *
       * That failure mode is nasty because it is silent — the read paths catch
       * query errors and fall back, so every page renders 200 with zero rows.
       *
       * ssl is off because the Worker is talking to Hyperdrive, not to Supabase:
       * Hyperdrive holds the TLS connection to the origin database itself, and
       * its endpoint advertises sslmode=disable.
       */
      return {
        source: "HYPERDRIVE binding",
        label: `${hd.user ?? "?"}@${hd.host}:${hd.port ?? 5432}/${hd.database ?? "?"}`,
        config: {
          host: hd.host,
          port: Number(hd.port ?? 5432),
          user: hd.user,
          password: hd.password,
          database: hd.database,
          ssl: false,
        },
      };
    }
  } catch {
    // Not inside a Cloudflare request context. Expected in Node; fall through.
  }

  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "No database connection available: the HYPERDRIVE binding is absent and DATABASE_URL is unset."
    );
  }

  // Node's URL parser handles the postgresql:// scheme, so the string form is
  // fine here. Password masked for the startup log.
  return {
    source: "DATABASE_URL",
    label: url.replace(/\/\/([^:/@]*):([^@]*)@/, "//$1:***@"),
    config: { connectionString: url },
  };
}

function createClient(config: PoolConfig) {
  const client = new PrismaClient({
    // The Rust query engine has no build for workerd, so the driver adapter is
    // not an optimisation here — it is the only way Prisma runs on Workers at
    // all. `pg` speaks Postgres over the TCP sockets Workers exposes.
    //
    // max is deliberately low: Hyperdrive is doing the real pooling, so each
    // isolate only needs enough local sockets to cover its own concurrency.
    //
    // maxUses: 1 is the load-bearing one. A TCP socket opened on Workers belongs
    // to the request that created it, and the runtime may close it once that
    // request finishes. A pooled connection reused by a *later* request is then
    // dead, and the query never resolves — the request hangs until the runtime
    // kills it with "your Worker's code had hung and would never generate a
    // response". It presents as the app working for the first few requests and
    // then serving 500s, which reads like load rather than a lifecycle bug.
    //
    // Retiring each connection after one use costs little because Hyperdrive
    // holds the real pool upstream; the local handshake is to its edge endpoint.
    adapter: new PrismaPg({ ...config, max: 5, maxUses: 1 }),

    // Emitted as events rather than printed, so the counter sees every
    // statement while the console stays quiet unless LOG_SQL is set.
    log: [
      { emit: "event", level: "query" },
      { emit: "stdout", level: "error" },
      ...(process.env.NODE_ENV === "development"
        ? ([{ emit: "stdout", level: "warn" }] as const)
        : []),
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

/**
 * Memoised per isolate, not per request.
 *
 * A Worker isolate serves many requests and Hyperdrive returns the same target
 * every time, so building a fresh PrismaClient (and a fresh pg pool) per
 * request would leak a pool per request with nothing to close it. Keying the
 * cache on the resolved target means a changed binding still rebuilds.
 */
const holder = (globalForPrisma.prismaHolder ??= {});

function getClient(): PrismaClient {
  const { config, source, label } = resolveDbTarget();
  const key = `${source}|${label}`;

  if (holder.client && holder.key === key) return holder.client;

  // Once per isolate. Worth keeping: when the connection is misconfigured on
  // Workers the driver error names neither the source nor the target, and this
  // is the only thing that distinguishes a missing Hyperdrive binding from a
  // bad DATABASE_URL.
  console.log(`[db] connecting via ${source}: ${label}`);

  holder.client = createClient(config);
  holder.key = key;
  return holder.client;
}

/**
 * Same import shape as before — 45 call sites do `prisma.article.findMany(...)`
 * and none of them need to know the client is now built on first touch rather
 * than at module load.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getClient();
    const value = Reflect.get(client, prop, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
