import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import dotenv from "dotenv";

/**
 * A PrismaClient for the standalone tsx scripts (seed, reset, set-admin,
 * sync-models, migrate-from-neon, create-admin).
 *
 * WHY THIS EXISTS: the schema sets `engineType = "client"` so Prisma runs on
 * Cloudflare Workers, which have no Rust query engine. That engine type has no
 * built-in connection handling at all — every client must be constructed with a
 * driver adapter, so the plain `new PrismaClient()` these scripts used now
 * throws "Missing configured driver adapter".
 *
 * The scripts also lost implicit .env loading: Prisma Client used to read .env
 * itself while resolving its datasource, and nothing does that once the
 * connection string is passed in explicitly. Hence the dotenv call below.
 *
 * The app itself does NOT use this — see prisma.ts, which prefers the
 * Hyperdrive binding when running on Workers and falls back to DATABASE_URL.
 */
export function createNodePrismaClient(): PrismaClient {
  // .env.local first so it wins, matching Next's own precedence.
  dotenv.config({ path: ".env.local", quiet: true });
  dotenv.config({ path: ".env", quiet: true });

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set — check .env in the project root.");
  }

  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
