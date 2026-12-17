const DEFAULT_RETURN_TO = "/carte";

export function sanitizeReturnTo(
  value: string | null | undefined,
  fallback = DEFAULT_RETURN_TO,
): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return fallback;
  }

  return value;
}

export function buildLoginUrl(returnTo: string): string {
  return `/auth/login?returnTo=${encodeURIComponent(sanitizeReturnTo(returnTo))}`;
}

export function buildSignupUrl(returnTo: string): string {
  return `/auth/signup?returnTo=${encodeURIComponent(sanitizeReturnTo(returnTo))}`;
}
