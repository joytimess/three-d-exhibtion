/**
 * The database has a single `admin` role, so the superadmin is the account whose
 * email matches the server-only `SUPERADMIN_EMAIL` (the same one `seed:superadmin`
 * provisions). Never call this from client code: the variable is not public.
 */
export function isSuperadminEmail(
  email: string | null | undefined,
  env: Record<string, string | undefined> = process.env
): boolean {
  const configured = env.SUPERADMIN_EMAIL?.trim().toLowerCase();
  const candidate = email?.trim().toLowerCase();
  return Boolean(configured && candidate && configured === candidate);
}
