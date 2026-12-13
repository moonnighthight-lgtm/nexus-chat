import type { Context, Next } from 'hono'
import { verifySession } from '../utils/jwt'
import type { Env } from '../types'

export type AuthContext = Context<{ Bindings: Env; Variables: { userId: string } }>

export async function authMiddleware(c: AuthContext, next: Next) {
  const header = c.req.header('Authorization')
  const cookie = c.req.header('Cookie') ?? ''
  const m = cookie.match(/nx_session=([^;]+)/)
  // WebSocket browser tidak bisa set Authorization header → izinkan token dari query
  const queryToken = c.req.query('token')
  const token = header?.startsWith('Bearer ')
    ? header.slice(7)
    : m?.[1] ?? queryToken ?? undefined

  if (!token) {
    return c.json({ error: 'Tidak terautentikasi' }, 401)
  }
  const userId = await verifySession(c.env, token)
  if (!userId) {
    return c.json({ error: 'Session tidak valid' }, 401)
  }
  c.set('userId', userId)
  await next()
}
