import type { Context, Next } from 'hono'
import type { Env } from '../types'

type Bucket = { count: number; resetAt: number }

const buckets = new Map<string, Bucket>()

/** Rate limiting in-memory per Worker isolate (cukup untuk workers.dev). */
export function rateLimit(limit: number, windowMs: number) {
  return async (c: Context<{ Bindings: Env }>, next: Next) => {
    const ip = c.req.header('CF-Connecting-IP') ?? 'unknown'
    const key = `${c.req.path}:${ip}`
    const now = Date.now()

    for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k)

    const b = buckets.get(key) ?? { count: 0, resetAt: now + windowMs }
    if (b.count >= limit) {
      return c.json({ error: 'Terlalu banyak permintaan, coba lagi nanti' }, 429)
    }
    b.count++
    buckets.set(key, b)
    await next()
  }
}
