import { SignJWT, jwtVerify } from 'jose'
import type { Env } from '../types'

const enc = new TextEncoder()

export async function signSession(env: Env, userId: string, days = 30): Promise<string> {
  const secret = enc.encode(env.JWT_SECRET)
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${days}d`)
    .sign(secret)
}

export async function verifySession(env: Env, token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, enc.encode(env.JWT_SECRET))
    return typeof payload.sub === 'string' ? payload.sub : null
  } catch {
    return null
  }
}
