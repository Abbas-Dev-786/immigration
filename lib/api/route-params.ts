/**
 * Typed dynamic route parameters for Next.js 16 Route Handlers
 * (`params` is a Promise that must be awaited).
 */

export interface RouteParams<TParams extends Record<string, string>> {
  readonly params: Promise<TParams>;
}
