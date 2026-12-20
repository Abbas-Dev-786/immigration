/** Small in-process sliding-window limiter used for public endpoint abuse guards. */

export interface RateLimitRule {
  readonly limit: number
  readonly windowMs: number
}

export interface RateLimitDecision {
  readonly allowed: boolean
  readonly remaining: number
  readonly retryAfterMs: number
}

export class SlidingWindowRateLimiter {
  private readonly entries = new Map<string, number[]>()
  private readonly now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  check(key: string, rule: RateLimitRule): RateLimitDecision {
    const current = this.now()
    const cutoff = current - rule.windowMs
    const recent = (this.entries.get(key) ?? []).filter(
      (timestamp) => timestamp > cutoff
    )

    if (recent.length >= rule.limit) {
      const oldest = recent[0] ?? current
      const retryAfterMs = Math.max(0, oldest + rule.windowMs - current)
      this.entries.set(key, recent)
      return { allowed: false, remaining: 0, retryAfterMs }
    }

    recent.push(current)
    this.entries.set(key, recent)
    return {
      allowed: true,
      remaining: Math.max(0, rule.limit - recent.length),
      retryAfterMs: 0,
    }
  }
}

export const portalUploadRateLimiter = new SlidingWindowRateLimiter()

export const intakeAnswerRateLimiter = new SlidingWindowRateLimiter();
export const intakeCompleteRateLimiter = new SlidingWindowRateLimiter();

export const smartSortRateLimiter = new SlidingWindowRateLimiter()

export const caseAiRateLimiter = new SlidingWindowRateLimiter()
