import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";
import doShardedTagCache from "@opennextjs/cloudflare/overrides/tag-cache/do-sharded-tag-cache";

/**
 * Next's default cache handler writes to the filesystem, which does not exist
 * on Workers. Each override below replaces one piece of that with a Cloudflare
 * primitive; without them ISR silently degrades to rendering on every request.
 */
export default defineCloudflareConfig({
  incrementalCache: r2IncrementalCache,
  queue: doQueue,

  /**
   * Durable Objects rather than the D1 tag cache.
   *
   * d1NextTagCache is the documented default but is broken in @opennextjs/
   * cloudflare 1.20.2: the migration the build emits creates
   * `revalidations(tag, revalidatedAt)` while the runtime selects
   * `(tag, revalidatedAt, stale, expire)`, so every tag lookup fails with
   * "D1_ERROR: no such column: stale" and pages using revalidateTag 500.
   *
   * The sharded DO cache creates its own schema on demand, so build output and
   * runtime cannot drift apart, and it needs no D1 database provisioned at all.
   */
  tagCache: doShardedTagCache(),
});
