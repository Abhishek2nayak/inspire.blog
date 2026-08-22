/**
 * Reorder the generated Prisma client's export conditions so `workerd` beats
 * `node`.
 *
 * WHY THIS EXISTS
 *
 * Prisma generates node_modules/.prisma/client/package.json with this shape:
 *
 *   "#main-entry-point": {
 *     "import": {
 *       "node":    "./index.js",   <-- Rust/Node runtime, loads wasm via fs
 *       "workerd": "./wasm.js",    <-- wasm runtime, loads wasm via import()
 *       ...
 *
 * Conditional exports resolve on FIRST MATCH in declaration order, not on
 * specificity. OpenNext bundles the server with esbuild using the workerd
 * condition, but `nodejs_compat` means the `node` condition is active too — and
 * `node` is listed first, so the Worker gets index.js and calls
 * `fs.readFileSync(".../query_compiler_bg.wasm")`, which has no filesystem to
 * read from. Every query then rejects.
 *
 * The failure is silent rather than loud: the read paths wrap queries in a
 * fallback, so pages render with zero rows and a 200 instead of erroring. That
 * is the worst possible shape for this bug, so it is worth the ugliness here.
 *
 * Reordering is safe in both directions. `next build`, `next dev` and the tsx
 * scripts all run in plain Node where the `workerd` condition is not active at
 * all, so they keep resolving to index.js exactly as before. Only a bundler
 * that explicitly asks for workerd sees a difference.
 *
 * This runs from postinstall (after `prisma generate`) and from `cf:build`,
 * because every `prisma generate` regenerates the file and drops the patch.
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkgPath = join(root, "node_modules", ".prisma", "client", "package.json");

if (!existsSync(pkgPath)) {
  console.log("[patch-prisma-workerd] no generated client yet — skipping");
  process.exit(0);
}

// Anything listed here is hoisted above "node", in this order.
const PREFERRED = ["workerd", "worker", "edge-light"];

/** Rebuild a condition map with the worker conditions moved ahead of `node`. */
function hoist(conditions) {
  if (!conditions || typeof conditions !== "object" || Array.isArray(conditions)) {
    return { value: conditions, changed: false };
  }

  const keys = Object.keys(conditions);
  const nodeAt = keys.indexOf("node");
  const needsHoist = PREFERRED.some((c) => {
    const at = keys.indexOf(c);
    return at !== -1 && nodeAt !== -1 && at > nodeAt;
  });

  if (!needsHoist) {
    // Recurse: exports[".'] nests require/import one level down.
    let changed = false;
    const out = {};
    for (const [k, v] of Object.entries(conditions)) {
      const r = hoist(v);
      out[k] = r.value;
      changed ||= r.changed;
    }
    return { value: out, changed };
  }

  const out = {};
  for (const c of PREFERRED) {
    if (c in conditions) out[c] = conditions[c];
  }
  for (const [k, v] of Object.entries(conditions)) {
    if (!(k in out)) out[k] = v;
  }
  return { value: out, changed: true };
}

const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
let patched = 0;

for (const field of ["imports", "exports"]) {
  if (!pkg[field]) continue;
  for (const [subpath, value] of Object.entries(pkg[field])) {
    const { value: next, changed } = hoist(value);
    if (changed) {
      pkg[field][subpath] = next;
      patched += 1;
    }
  }
}

if (patched === 0) {
  console.log("[patch-prisma-workerd] already ordered — nothing to do");
} else {
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
  console.log(`[patch-prisma-workerd] hoisted workerd above node in ${patched} entr${patched === 1 ? "y" : "ies"}`);
}
