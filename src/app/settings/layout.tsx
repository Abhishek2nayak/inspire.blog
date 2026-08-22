import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

/**
 * Session gate for /settings.
 *
 * This used to live in proxy.ts (Next 16's rename of middleware.ts). That file
 * is gone because Next 16 pins proxy to the Node runtime and OpenNext cannot
 * deploy Node middleware to Workers — see opennextjs-cloudflare#962.
 *
 * Losing it cost nothing anywhere else: /dashboard and /editor already gate on
 * getCurrentAdmin() in their own layouts, and /saved and /sell already redirect
 * from their pages. /settings was the only route the proxy alone protected.
 *
 * The page itself is a client component that also redirects once useSession()
 * resolves, but that only happens after the shell has shipped and the spinner
 * has flashed. Doing it here restores the clean 307 the proxy used to send.
 * Nothing sensitive was ever exposed either way — /api/auth/me 401s on both
 * GET and PATCH — so this is a UX guarantee layered on an existing API guard.
 */
export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user?.id) redirect("/login?callbackUrl=/settings");

  return <>{children}</>;
}
