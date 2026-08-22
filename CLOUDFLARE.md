# Deploying Makeframe to Cloudflare Workers

The app runs on Cloudflare Workers via [`@opennextjs/cloudflare`](https://opennext.js.org/cloudflare).
Everything in this file needs an authenticated Cloudflare account, which is why
it is written down rather than scripted into the build.

Vercel is untouched by any of this. Nothing below changes DNS, so `main` keeps
serving the live site until you deliberately cut over at step 7.

## 0. One-time: log in

```bash
npx wrangler login
```

## 1. Create Hyperdrive (the database path)

The Worker never talks to Supabase directly — Hyperdrive pools connections at
the edge in front of it. Create it against the **session/direct** connection
(port 5432), not the transaction pooler on 6543: Hyperdrive is itself the
pooler, and stacking it on pgbouncer buys nothing.

```bash
npx wrangler hyperdrive create makeframe-db --connection-string="<your DIRECT_URL>"
```

If that fails to connect, Supabase's direct host may be IPv6-only for your
project. Use the **session** pooler string (pooler host, port 5432) instead —
not the 6543 transaction pooler.

Copy the returned id into `wrangler.jsonc`, replacing
`<REPLACE_WITH_HYPERDRIVE_ID>`.

## 2. Create the R2 bucket (ISR cache)

Fourteen pages use `revalidate`. Workers has no filesystem, so rendered pages
live in R2 — without this every "cached" page re-renders on every request.

```bash
npx wrangler r2 bucket create makeframe-cache
```

The tag cache (`revalidateTag`) and the revalidation queue both run on Durable
Objects and need no provisioning — they are declared in `wrangler.jsonc` and
create their own storage on first use.

## 3. Build-time environment

`NEXT_PUBLIC_*` values are inlined into the client bundle during `next build`,
so they must be in `.env` **before** you build — they are not secrets and
cannot be set with `wrangler secret`:

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_ADSENSE_CLIENT`
- `NEXT_PUBLIC_GOOGLE_VERIFICATION`
- `NEXT_PUBLIC_PAID_PROMPTS`

While staging, point `NEXT_PUBLIC_APP_URL` at the `workers.dev` URL, then
rebuild when you move to the real domain.

## 4. Deploy once to create the Worker

**Workers Paid ($5/mo) is required**, for two independent reasons. The bundle is
~3.7 MB gzipped against a 3 MB free-plan cap — and dropping both `next/og`
routes only reaches 3.11 MB, so there is no trim that fits. Separately, the free
plan allows 10 ms CPU per request while `bcrypt.hash(password, 12)` in
`/api/auth/register` costs 250–400 ms, so sign-up would fail regardless of size.
Upgrade first or the deploy is rejected at validation with `[code: 10027]`.

Secrets attach to a Worker that already exists, so deploying comes before
setting them. Until this step runs, `wrangler secret` fails with
`Worker "makeframe" not found. If this is a new Worker, run wrangler deploy first`.

```bash
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE="$(grep '^DATABASE_URL=' .env | cut -d= -f2-)"
npm run cf:deploy
```

That export is not optional and not a dev-only concern. `opennextjs-cloudflare
deploy` starts a local Miniflare to resolve bindings before uploading, and that
path reads the variable from the shell — it does **not** load `.env` the way
Next does. Without it the deploy dies on
`When developing locally, you should use a local Postgres connection string to
emulate Hyperdrive`, which reads like a `next dev` problem and is not one.

This runs `next build`, bundles for workerd, and uploads. It prints a
`https://makeframe.<subdomain>.workers.dev` URL. Vercel is still serving your
domain at this point.

Expect this first deploy to be half-broken: pages that only read the database
work, because Hyperdrive is already bound, but anything touching auth, uploads
or generation fails until step 5. That is the expected intermediate state, not
a bad deploy.

## 5. Runtime secrets

These are read by the Worker at request time. `DATABASE_URL` and `DIRECT_URL`
are deliberately absent — Hyperdrive supplies the connection, and putting a
second copy of the credentials on the Worker would only create something to
forget to rotate. The `NEXT_PUBLIC_*` values are absent too: they were inlined
into the client bundle at step 3 and are not secrets.

Nine values, so `secret bulk` beats nine interactive prompts. It accepts a
`.env`-format file:

```bash
# .env.cloudflare — matches the .env* rule in .gitignore, so it is never committed
npx wrangler secret bulk .env.cloudflare
```

Build that file from `.env`, keeping only these keys:

```
NEXTAUTH_SECRET
NEXTAUTH_URL            <- the workers.dev URL from step 4, NOT the Vercel one
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
CLOUDINARY_CLOUD_NAME
CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET
ANTHROPIC_API_KEY
ADMIN_EMAILS
```

Delete the file once the upload succeeds — Cloudflare now holds the values, and
`npx wrangler secret list` confirms all nine landed (names only, never values).

For a single value later, `npx wrangler secret put NEXTAUTH_URL` prompts with
hidden input. Setting a secret creates a new Worker version by itself, so no
redeploy is needed unless you also changed code or a `NEXT_PUBLIC_*` value.

`NEXTAUTH_URL` must match the origin the browser actually uses, or the OAuth
callback fails. Set it to the `workers.dev` URL for staging and update it at
cutover. Add that same `workers.dev` callback URL to the Google OAuth client,
otherwise Google sign-in returns `redirect_uri_mismatch`.

## 6. Verify before cutting over

Worth clicking through, because these are the paths that broke during the
migration and would not show up on the homepage:

- `/prompts`, `/tags`, `/categories` — should list real rows. **Empty lists with
  a 200 mean the database path is broken**, not that the data is missing; the
  read paths swallow query errors and render a fallback.
- `/sitemap.xml`, `/feed.xml`, `/api/search?q=logo` — 200, not 500.
- Sign in with Google, and with email/password.
- `/settings` while signed out — should bounce to `/login`.
- `/dashboard` as a non-admin — should 404.
- Upload an image in the editor (exercises Cloudinary).
- Reload a `/prompts` page several times. Failures from connection reuse only
  appear on later requests, not the first.

Tail live logs while you do it:

```bash
npx wrangler tail
```

## 7. Cut over

Only once step 6 is clean:

1. Add the custom domain to the Worker (Workers &rarr; makeframe &rarr; Settings &rarr; Domains).
2. Update `NEXTAUTH_URL` and `NEXT_PUBLIC_APP_URL` to the real domain, add the
   production callback URL in Google OAuth, and redeploy.
3. Move DNS to Cloudflare.
4. Keep the Vercel deployment for a day or two as a rollback.

## Local development

`next dev` is unchanged:

```bash
npm run dev
```

Hyperdrive has no local emulator, so `.env` carries
`CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` (same value as
`DATABASE_URL`) for `next dev` to proxy through.

To run the actual Worker locally instead — worth doing before any deploy, since
it catches workerd-specific failures that `next dev` cannot:

```bash
npm run cf:preview
```

`.dev.vars` (gitignored) must exist containing `NEXTJS_ENV=development`, which
is what tells the Worker to load `.env` locally.

## Things that will bite you

**Prisma resolves to the wrong runtime without a patch.** Prisma's generated
`package.json` lists the `node` export condition before `workerd`, and first
match wins — so with `nodejs_compat` enabled the Worker loads the Node client
and tries to `fs.readFileSync` its wasm query compiler. `scripts/patch-prisma-workerd.mjs`
reorders those conditions and runs from both `postinstall` and `cf:build`.
**Any bare `prisma generate` silently undoes it** — rerun the patch, or just use
`npm run cf:build`, which always does.

**Connections cannot be reused across requests.** `src/lib/prisma.ts` sets
`maxUses: 1`. Without it a Worker isolate hands a later request a socket that
the runtime already closed, and that request hangs until it is killed. It looks
like intermittent 500s under load rather than a lifecycle bug.

**A failed query renders an empty page, not an error.** The read paths wrap
queries in fallbacks, so a broken database path is a 200 with no rows. When
something looks "empty", check `wrangler tail` before assuming it is the data.
The `[db] connecting via …` line printed once per isolate tells you which source
the connection came from.

**Redirects from layouts arrive as a meta refresh.** `proxy.ts` was deleted (Next
16 pins it to the Node runtime, which OpenNext cannot deploy — see
[opennextjs-cloudflare#962](https://github.com/opennextjs/opennextjs-cloudflare/issues/962)).
The guards moved into the route layouts, which is safe — no protected content is
served — but because the redirect is thrown after the response starts streaming,
Next falls back to `<meta http-equiv="refresh" content="1;…">` instead of a 307.
Signed-out users hit a ~1s pause on `/settings`, `/saved` and `/sell`. This
resolves itself if OpenNext gains Node-middleware support.

**The D1 tag cache is broken in @opennextjs/cloudflare 1.20.2.** The migration it
emits creates `revalidations(tag, revalidatedAt)` while its runtime selects
`(tag, revalidatedAt, stale, expire)`. We use the sharded Durable Object tag
cache instead, which manages its own schema.
