/**
 * Maps raw Supabase Auth error messages to safe, user-facing copy.
 * Unknown messages fall back to a generic message so internals never leak.
 */

const AUTH_ERROR_RULES: ReadonlyArray<{ readonly pattern: RegExp; readonly message: string }> = [
  { pattern: /invalid login credentials/i, message: "Incorrect email or password." },
  {
    pattern: /user already registered|already been registered/i,
    message: "An account with this email already exists. Sign in instead.",
  },
  { pattern: /email not confirmed/i, message: "Confirm your email address before signing in." },
  { pattern: /password should be at least/i, message: "Password must be at least 8 characters." },
  { pattern: /invalid email|unable to validate email/i, message: "Enter a valid email address." },
  { pattern: /rate limit|too many requests/i, message: "Too many attempts. Wait a moment and try again." },
  { pattern: /signups? not allowed|signup is disabled/i, message: "New sign-ups are currently disabled." },
];

const GENERIC_AUTH_ERROR = "Authentication failed. Please try again.";

export function mapAuthErrorMessage(rawMessage: string | null | undefined): string {
  if (typeof rawMessage === "string" && rawMessage.length > 0) {
    for (const rule of AUTH_ERROR_RULES) {
      if (rule.pattern.test(rawMessage)) return rule.message;
    }
  }
  return GENERIC_AUTH_ERROR;
}
